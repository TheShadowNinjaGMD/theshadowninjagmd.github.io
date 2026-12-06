#!/usr/bin/env zsh
set -euo pipefail

USER="TheShadowNinjaGMD"
API="${GITHUB_API_URL:-https://api.github.com}"
OUT="${STATS_OUT:-data/stats.json}"
TOKEN="${GITHUB_TOKEN:-}"

for cmd in curl jq; do
  if ! (( $+commands[$cmd] )); then
    echo "Error: Required tool '$cmd' is not installed." >&2
    exit 1
  fi
done

typeset -a CURL_ARGS
CURL_ARGS=(-s -H "Accept: application/vnd.github+json")
if [[ -n "$TOKEN" ]]; then
  CURL_ARGS+=(-H "Authorization: Bearer $TOKEN")
fi

fetch_paginated() {
  local url="$1"
  local all_data="[]"

  while [[ -n "$url" ]]; do
    local response_file header_file code
    response_file=$(mktemp)
    header_file=$(mktemp)

    code=$(curl "${CURL_ARGS[@]}" -D "$header_file" -o "$response_file" -w "%{http_code}" "$url")
    
    if [[ "$code" -ge 400 ]]; then
      echo "Error: HTTP $code from $url" >&2
      cat "$response_file" >&2
      rm -f "$response_file" "$header_file"
      exit 1
    fi

    all_data=$(jq --argjson prev "$all_data" '$prev + .' "$response_file")

    local next_url=""
    if grep -q 'rel="next"' "$header_file"; then
      next_url=$(grep -i '^Link:' "$header_file" | tr ',' '\n' | grep 'rel="next"' | sed -E 's/.*<([^>]+)>.*/\1/')
    fi

    rm -f "$response_file" "$header_file"
    url="$next_url"
  done

  echo "$all_data"
}

echo "Fetching repositories for $USER..."
REPOS_URL="${API}/users/${USER}/repos?type=owner&per_page=100"
RAW_REPOS=$(fetch_paginated "$REPOS_URL")

if [[ $(echo "$RAW_REPOS" | jq 'length') -eq 0 ]]; then
  echo "GitHub returned no repositories; keeping the old snapshot." >&2
  exit 1
fi

PREVIOUS="{}"
if [[ -f "$OUT" ]]; then
  PREVIOUS=$(cat "$OUT")
fi

FILTERED_REPOS=$(echo "$RAW_REPOS" | jq '[.[] | select(.fork == false and .private == false)] | sort_by(.name)')
REPO_COUNT=$(echo "$FILTERED_REPOS" | jq 'length')
PROCESSED_REPOS="[]"

for i in {0..$((REPO_COUNT - 1))}; do
  r=$(echo "$FILTERED_REPOS" | jq --argjson i "$i" '.[$i]')
  name=$(echo "$r" | jq -r '.name')
  description=$(echo "$r" | jq -r '.description // empty')
  html_url=$(echo "$r" | jq -r '.html_url')
  homepage=$(echo "$r" | jq -r '.homepage // empty')
  language=$(echo "$r" | jq -r '.language // empty')
  stars=$(echo "$r" | jq -r '.stargazers_count // 0')
  forks=$(echo "$r" | jq -r '.forks_count // 0')
  pushed_at=$(echo "$r" | jq -r '.pushed_at // empty')

  old_repo=$(echo "$PREVIOUS" | jq --arg name "$name" '.repos[]? | select(.name == $name)')
  old_commits=$(echo "$old_repo" | jq -r '.commits // "null"')
  old_downloads=$(echo "$old_repo" | jq -r '.downloads // "null"')
  old_version=$(echo "$old_repo" | jq -r '.version // "null"')

  [[ -z "$old_commits" ]] && old_commits="null"
  [[ -z "$old_downloads" ]] && old_downloads="null"
  [[ -z "$old_version" ]] && old_version="null"
  
  if [[ "$description" == "null" || -z "$description" ]]; then
    description=$(echo "$old_repo" | jq -r '.description // "null"')
  fi
  if [[ "$homepage" == "null" || -z "$homepage" ]]; then
    homepage=$(echo "$old_repo" | jq -r '.homepage // "null"')
  fi
  [[ -z "$description" ]] && description="null"
  [[ -z "$homepage" ]] && homepage="null"

  echo "Processing repo: $name..."

  commits="$old_commits"
  commits_at="$pushed_at"
  
  commits_response=$(mktemp)
  commits_header=$(mktemp)
  commit_code=$(curl "${CURL_ARGS[@]}" -D "$commits_header" -o "$commits_response" -w "%{http_code}" "${API}/repos/${USER}/${name}/commits?per_page=1")
  
  if [[ "$commit_code" -eq 200 ]]; then
    if grep -q 'rel="last"' "$commits_header"; then
      link_line=$(grep -i '^Link:' "$commits_header")
      last_page=$(echo "$link_line" | sed -E 's/.*[?&]page=([0-9]+)[^>]*>;\s*rel="last".*/\1/')
      if [[ "$last_page" =~ ^[0-9]+$ ]]; then
        commits="$last_page"
      fi
    else
      commits=$(jq 'length' "$commits_response")
    fi
  else
    echo "Warning: Failed to fetch commits for $name (HTTP $commit_code)" >&2
  fi
  rm -f "$commits_response" "$commits_header"

  version="$old_version"
  downloads="$old_downloads"
  
  releases_json=$(curl "${CURL_ARGS[@]}" "${API}/repos/${USER}/${name}/releases" 2>/dev/null || echo "[]")
  if echo "$releases_json" | jq -e 'type == "array"' >/dev/null 2>&1; then
    valid_releases=$(echo "$releases_json" | jq '[.[] | select(.draft == false)]')
    if [[ $(echo "$valid_releases" | jq 'length') -gt 0 ]]; then
      non_pre=$(echo "$valid_releases" | jq -r '[.[] | select(.prerelease == false)][0].tag_name // empty')
      if [[ -n "$non_pre" && "$non_pre" != "null" ]]; then
        version="$non_pre"
      fi
      
      downloads=$(echo "$valid_releases" | jq '[.[].assets[]? | select(.name | test("\\.(xml|sig|sha256|txt)$"; "i") | not) | .download_count] | add // 0')
    fi
  fi

  repo_obj=$(jq -n \
    --arg name "$name" \
    --arg desc "$description" \
    --arg url "$html_url" \
    --arg home "$homepage" \
    --arg lang "$language" \
    --argjson stars "${stars:-0}" \
    --argjson forks "${forks:-0}" \
    --arg pushed "$pushed_at" \
    --argjson commits "${commits:-null}" \
    --arg commitsAt "$commits_at" \
    --argjson downloads "${downloads:-null}" \
    --arg version "$version" \
    '{
      name: $name,
      description: (if $desc == "null" or $desc == "" then null else $desc end),
      html_url: $url,
      homepage: (if $home == "null" or $home == "" then null else $home end),
      language: (if $lang == "" then null else $lang end),
      stars: $stars,
      forks: $forks,
      pushedAt: (if $pushed == "" then null else $pushed end),
      fork: false,
      commits: $commits,
      commitsAt: (if $commitsAt == "null" or $commitsAt == "" then null else $commitsAt end),
      downloads: $downloads,
      version: (if $version == "null" or $version == "" then null else $version end)
    }')

  PROCESSED_REPOS=$(echo "$PROCESSED_REPOS" | jq --argjson r "$repo_obj" '. + [$r]')
done

NEW_JSON=$(jq -n --arg gen "$(date -u +"%Y-%m-%dT%H:%M:%SZ")" --argjson repos "$PROCESSED_REPOS" '{generatedAt: $gen, repos: $repos}')
OLD_REPOS_ONLY=$(echo "$PREVIOUS" | jq '.repos // []')
NEW_REPOS_ONLY=$(echo "$PROCESSED_REPOS" | jq '.')

if [[ "$OLD_REPOS_ONLY" == "$NEW_REPOS_ONLY" ]]; then
  echo "No change."
else
  mkdir -p "$(dirname "$OUT")"
  echo "$NEW_JSON" | jq '.' > "$OUT"
  echo "Wrote $REPO_COUNT repositories to $OUT."
fi

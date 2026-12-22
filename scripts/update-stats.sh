#!/usr/bin/env bash
# Writes data/stats.json from the GitHub API. Run by .github/workflows/stats.yml.
# A value that cannot be fetched keeps its previous figure instead of being blanked.
# Needs: bash, curl, jq. Optional: GITHUB_TOKEN (raises the API limit), GITHUB_API_URL, STATS_OUT.

set -euo pipefail

OWNER='TheShadowNinjaGMD'
API="${GITHUB_API_URL:-https://api.github.com}"
OUT="${STATS_OUT:-data/stats.json}"
TOKEN="${GITHUB_TOKEN:-}"

for tool in curl jq; do
  command -v "$tool" >/dev/null 2>&1 || { echo "Missing required tool: $tool" >&2; exit 1; }
done

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
LINK=''

# api_get PATH OUTFILE: fetch one page into OUTFILE and set LINK to its Link header.
api_get() {
  local path="$1" out="$2" code
  local args=(-sS -o "$out" -D "$TMP/headers" -w '%{http_code}' -H 'Accept: application/vnd.github+json')
  [ -n "$TOKEN" ] && args+=(-H "Authorization: Bearer $TOKEN")
  code="$(curl "${args[@]}" "$API/$path")" || { echo "curl failed: $path" >&2; return 1; }
  LINK="$(grep -i '^link:' "$TMP/headers" | tr -d '\r' || true)"
  case "$code" in
    2??) return 0 ;;
    *) echo "$code $path" >&2; return 1 ;;
  esac
}

# api_all PATH OUTFILE: fetch every page and merge them into one JSON array.
api_all() {
  local path="$1" out="$2" sep='?' page=1
  case "$path" in *\?*) sep='&' ;; esac
  rm -f "$TMP"/page-*.json
  while :; do
    api_get "${path}${sep}per_page=100&page=${page}" "$TMP/page-$(printf '%04d' "$page").json" || return 1
    case "$LINK" in *'rel="next"'*) page=$((page + 1)) ;; *) break ;; esac
  done
  jq -s 'add // []' "$TMP"/page-*.json > "$out"
}

if [ -f "$OUT" ] && jq -e '.repos' "$OUT" >/dev/null 2>&1; then
  cp "$OUT" "$TMP/previous.json"
else
  echo '{"repos":[]}' > "$TMP/previous.json"
fi

# A failure here stops the run.
api_all "users/${OWNER}/repos?type=owner" "$TMP/list.json"
if [ "$(jq 'length' "$TMP/list.json")" -eq 0 ]; then
  echo 'GitHub returned no repositories; keeping the old snapshot.' >&2
  exit 1
fi

echo '[]' > "$TMP/repos.json"

while IFS= read -r repo_json; do
  name="$(jq -r '.name' <<<"$repo_json")"
  pushed="$(jq -r '.pushed_at' <<<"$repo_json")"
  old="$(jq -c --arg n "$name" '(.repos[] | select(.name == $n)) // {}' "$TMP/previous.json" | head -n1)"
  [ -n "$old" ] || old='{}'

  entry="$(jq -c --argjson old "$old" '{
      name: .name,
      description: (.description // $old.description // null),
      html_url: .html_url,
      homepage: (if (.homepage // "") != "" then .homepage elif ($old.homepage // "") != "" then $old.homepage else null end),
      language: .language,
      stars: .stargazers_count,
      forks: .forks_count,
      pushedAt: .pushed_at,
      fork: false,
      commits: ($old.commits // null),
      commitsAt: ($old.commitsAt // null),
      downloads: ($old.downloads // null),
      version: ($old.version // null)
    }' <<<"$repo_json")"

  # Commit count: the page number of the last page when asking for one commit per page.
  if api_get "repos/${OWNER}/${name}/commits?per_page=1" "$TMP/commits.json"; then
    last="$(sed -nE 's/.*[?&]page=([0-9]+)>; *rel="last".*/\1/p' <<<"$LINK" | head -n1)"
    [ -n "$last" ] || last="$(jq 'length' "$TMP/commits.json")"
    entry="$(jq -c --argjson c "$last" --arg at "$pushed" '.commits = $c | .commitsAt = $at' <<<"$entry")"
  else
    echo "warning: commit count unavailable for $name" >&2
  fi

  # Release version and download count. Update feeds and checksums are not downloads.
  if api_all "repos/${OWNER}/${name}/releases" "$TMP/releases.json"; then
    if [ "$(jq '[.[] | select(.draft | not)] | length' "$TMP/releases.json")" -gt 0 ]; then
      rel="$(jq -c '[.[] | select(.draft | not)] | {
          version: (map(select(.prerelease | not)) | .[0].tag_name // null),
          downloads: ([.[].assets[] | select(.name | test("\\.(xml|sig|sha256|txt)$"; "i") | not) | .download_count] | add // 0)
        }' "$TMP/releases.json")"
      entry="$(jq -c --argjson r "$rel" '.version = $r.version | .downloads = $r.downloads' <<<"$entry")"
    fi
  else
    echo "warning: releases unavailable for $name" >&2
  fi

  jq -c --argjson e "$entry" '. + [$e]' "$TMP/repos.json" > "$TMP/repos.next" && mv "$TMP/repos.next" "$TMP/repos.json"
done < <(jq -c '[.[] | select((.fork | not) and (.private | not))] | sort_by(.name | ascii_downcase) | .[]' "$TMP/list.json")

# Leave the file alone (and make no commit) when nothing changed.
if [ "$(jq -c '.' "$TMP/repos.json")" = "$(jq -c '.repos' "$TMP/previous.json")" ]; then
  echo 'No change.'
else
  mkdir -p "$(dirname "$OUT")"
  jq --indent 1 --arg at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" '{generatedAt: $at, repos: .}' "$TMP/repos.json" > "$TMP/stats.json"
  mv "$TMP/stats.json" "$OUT"
  echo "Wrote $(jq 'length' "$TMP/repos.json") repositories to $OUT."
fi

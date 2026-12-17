#!/usr/bin/env bash
# ./upload.sh [--dry-run] ["Сообщение коммита"]
set -euo pipefail

url=https://github.com/ArtemShamaev/Barnocraft-download.git
dry_run=false
case "${1:-}" in
    --dry-run) dry_run=true; shift ;;
    -h|--help) echo 'Использование: ./upload.sh [--dry-run] ["Сообщение коммита"]'; exit 0 ;;
    -*) echo "Неизвестный параметр $1" >&2; exit 2 ;;
esac
if (( $# > 1 )); then echo 'Передайте сообщение коммита в кавычках.' >&2; exit 2; fi
message=${1:-Обновить Barnocraft}
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
root=$PWD
command -v git >/dev/null || { echo 'Установите Git.' >&2; exit 1; }
for file in index.html play.html server.js Barnocraft-iOS.zip; do
    [[ -s "$file" ]] || { echo "Не найден $file. Проверьте комплект проекта." >&2; exit 1; }
done

# Use an isolated index even when launched inside a different Git checkout.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_COMMON_DIR GIT_OBJECT_DIRECTORY
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
git init -q -b main "$tmp/repo"
repo() { git --no-pager --git-dir="$tmp/repo/.git" --work-tree="$root" "$@"; }
repo remote add origin "$url"
if command -v gh >/dev/null && gh auth status --hostname github.com >/dev/null 2>&1; then
    repo config credential.https://github.com.helper ''
    repo config --add credential.https://github.com.helper '!gh auth git-credential'
fi

# Collect local paths before reading the remote tree, so remote-only files survive.
repo ls-files -z --others --exclude-standard >"$tmp/paths"
for zip in Barnocraft-Render.zip Barnocraft-Yandex.zip Barnocraft-Yandex-Media.zip; do
    if [[ -f "$zip" ]]; then printf '%s\0' "$zip" >>"$tmp/paths"; fi
done
echo "Проверяю $url"
if ! repo ls-remote --symref origin HEAD 'refs/heads/*' >"$tmp/refs"; then
    echo 'Проверьте доступ к Barnocraft-download. Для входа выполните gh auth login.' >&2
    exit 1
fi
branch=$(awk '$1=="ref:" && $3=="HEAD" {sub(/^refs\/heads\//,"",$2); print $2; exit}' "$tmp/refs")
if [[ -n "$branch" ]]; then
    repo fetch -q --depth=1 origin "refs/heads/$branch"
    repo update-ref HEAD FETCH_HEAD
    repo read-tree HEAD
elif [[ ! -s "$tmp/refs" ]]; then
    branch=main
else
    echo 'Не удалось определить основную ветку. Проверьте настройки репозитория.' >&2
    exit 1
fi

repo --literal-pathspecs add -f --pathspec-from-file="$tmp/paths" --pathspec-file-nul
echo "Ветка GitHub — $branch"
if repo diff --cached --quiet; then
    echo 'Все файлы уже опубликованы.'
    exit 0
fi
repo -c core.quotePath=false diff --cached --stat
if "$dry_run"; then
    echo 'Предпросмотр завершён. На GitHub ничего не отправлено.'
    exit 0
fi
repo commit -q -m "$message"
if ! repo push origin "HEAD:refs/heads/$branch"; then
    echo 'Публикация не удалась. Проверьте права на запись и изменения в основной ветке.' >&2
    exit 1
fi
echo "Готово — ${url%.git}"

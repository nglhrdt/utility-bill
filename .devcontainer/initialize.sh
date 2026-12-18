#!/bin/sh
set -eu

directory=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
env_file="$directory/.env"

if [ ! -e "$env_file" ]; then
    umask 077
    temporary_file=$(mktemp "$directory/.env.XXXXXX")
    trap 'rm -f -- "$temporary_file"' EXIT HUP INT TERM
    secret=$(openssl rand -hex 48)
    printf 'AUTHENTIK_SECRET_KEY=%s\n' "$secret" > "$temporary_file"
    mv -- "$temporary_file" "$env_file"
fi

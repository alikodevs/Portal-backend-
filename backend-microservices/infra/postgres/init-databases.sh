#!/bin/bash
set -e
set -u

function create_user_and_database() {
	local database=$1
	echo "  Creating database '$database'"
	psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" <<-EOSQL
	    SELECT 'CREATE DATABASE $database'
	    WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '$database')\gexec
EOSQL
}

if [ -n "$POSTGRES_MULTIPLE_DATABASES" ]; then
	echo "Multiple database creation requested: $POSTGRES_MULTIPLE_DATABASES"
	for db in $(echo $POSTGRES_MULTIPLE_DATABASES | tr ',' ' '); do
		create_user_and_database $db
	done
	echo "Multiple databases created"
fi

if [ -n "${POSTGRES_SHARED_SCHEMAS:-}" ] && [ -n "${POSTGRES_MULTIPLE_DATABASES:-}" ]; then
	shared_database=$(echo "$POSTGRES_MULTIPLE_DATABASES" | cut -d',' -f1)
	for schema in $(echo "$POSTGRES_SHARED_SCHEMAS" | tr ',' ' '); do
		echo "  Creating schema '$schema' in '$shared_database'"
		psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$shared_database" -c "CREATE SCHEMA IF NOT EXISTS \"$schema\";"
	done
fi

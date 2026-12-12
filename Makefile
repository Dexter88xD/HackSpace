COMPOSE = docker compose -f docker-compose.yml --env-file .env

.PHONY: all up start stop down re ps logs help \
        db migration migration-generate seed admin adminer \
        lint lint-fix typecheck build \
        clean-volumes

# ==============================
# Application Lifecycle
# ==============================

all: up
	$(MAKE) admin

up:
	$(COMPOSE) up -d --build --wait --wait-timeout 180

start:
	$(COMPOSE) start

stop:
	$(COMPOSE) --profile "*" stop

down:
	$(COMPOSE) --profile "*" down

re: down
	$(MAKE) up

ps:
	$(COMPOSE) --profile "*" ps $(service)

logs:
	$(COMPOSE) --profile "*" logs -f $(service)

# ==============================
# Database
# ==============================

db:
	$(COMPOSE) exec db sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

adminer:
	$(COMPOSE) up -d adminer caddy

migration:
	$(COMPOSE) exec -T backend npm run migration:run

migration-generate:
	@test -n "$(name)" || { echo "Usage: make migration-generate name=<MigrationName>" >&2; exit 1; }
	$(COMPOSE) exec -T backend npm run typeorm -- migration:generate -d src/database/data-source.ts "src/database/migrations/$(name)"

seed:
	$(COMPOSE) exec -T backend npm run seed:dev

admin:
	$(COMPOSE) exec -T backend npm run admin:create

# ==============================
# Code Quality
# ==============================

lint:
	$(COMPOSE) exec -T backend npm run lint
	$(COMPOSE) exec -T frontend npm run lint

lint-fix:
	$(COMPOSE) exec -T backend npm run lint:fix
	$(COMPOSE) exec -T frontend npm run lint:fix

typecheck:
	$(COMPOSE) exec -T backend npm run typecheck
	$(COMPOSE) exec -T frontend npm run typecheck

build:
	$(COMPOSE) exec -T backend npm run build
	$(COMPOSE) exec -T frontend npm run build

# ==============================
# Cleanup
# ==============================

clean-volumes:
	$(COMPOSE) --profile "*" down -v

# ==============================
# Help
# ==============================

help:
	@echo "HackSpace - Available Commands"
	@echo ""
	@echo "Application:"
	@echo "  make             Start application and bootstrap admin"
	@echo "  make up          Build and start the application"
	@echo "  make down        Stop and remove containers"
	@echo "  make start       Start existing containers"
	@echo "  make stop        Stop containers"
	@echo "  make re          Restart and rebuild"
	@echo "  make ps [service=<name>]    Show container status"
	@echo "  make logs [service=<name>]  Follow container logs"
	@echo ""
	@echo "Database:"
	@echo "  make db          Open PostgreSQL shell"
	@echo "  make adminer     Start the optional database administration tool"
	@echo "  make migration   Run database migrations"
	@echo "  make migration-generate name=<Name>"
	@echo "  make seed        Populate development data"
	@echo "  make admin       Create the initial administrator"
	@echo ""
	@echo "Code Quality:"
	@echo "  make lint        Check code quality"
	@echo "  make lint-fix    Fix supported lint issues"
	@echo "  make typecheck   Check TypeScript types"
	@echo "  make build       Compile applications"
	@echo ""
	@echo "Cleanup:"
	@echo "  make clean-volumes  DELETE all Compose-managed volumes"

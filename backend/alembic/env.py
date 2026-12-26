import app.ingredients.models  # noqa: F401
from logging.config import fileConfig
from sqlalchemy import engine_from_config, pool
from alembic import context

from app.core.config import settings
from app.core.database import Base

# Import seluruh model agar terdaftar di Base.metadata
from app.auth.models import User, Session  # noqa: F401
from app.audit.models import AuditLog  # noqa: F401
from app.businesses.models import Business  # noqa: F401
from app.members.models import BusinessMember  # noqa: F401
from app.products.models import Product, ProductOptionGroup, ProductOptionItem, InventoryMovement  # noqa: F401
from app.sales.models import Sale, SaleItem, SaleItemOption  # noqa: F401
from app.expenses.models import Expense  # noqa: F401
from app.shifts.models import Shift  # noqa: F401
from app.ai.models import AIChatMessage, AIConversation  # noqa: F401

config = context.config
config.set_main_option("sqlalchemy.url", settings.DATABASE_URL)

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
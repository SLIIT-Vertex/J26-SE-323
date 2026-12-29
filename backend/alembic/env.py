from logging.config import fileConfig

from sqlalchemy import engine_from_config, pool

from alembic import context
from app.adaptive_tutor.infrastructure import production_models as production_tutor_models  # noqa: F401
from app.adaptive_tutor.infrastructure import (
    tutor_assessment as tutor_assessment_models,  # noqa: F401
)
from app.adaptive_tutor.infrastructure import tutor_history as tutor_history_models  # noqa: F401
from app.config import get_settings
from app.curriculum.infrastructure import models as curriculum_models  # noqa: F401
from app.gamification.infrastructure.db import models as gamification_models  # noqa: F401
from app.identity import models as identity_models  # noqa: F401
from app.knowledge_tracing.infrastructure.db import models as knowledge_tracing_models  # noqa: F401
from app.learner_state.infrastructure.db import models as learner_state_models  # noqa: F401
from app.shared.database.base import Base
from app.shared.learner import model  # noqa: F401

config = context.config
config.set_main_option("sqlalchemy.url", get_settings().database_url)

if config.config_file_name:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    context.configure(
        url=config.get_main_option("sqlalchemy.url"),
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

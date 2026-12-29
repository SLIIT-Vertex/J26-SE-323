"""Explicit fail-closed composition for authenticated Tutor delivery."""

from functools import lru_cache
from pathlib import Path

from sqlalchemy.orm import Session

from app.adaptive_tutor.application.context_assembly import EvidenceOrigin, EvidenceSource
from app.adaptive_tutor.application.orchestration import TutorOrchestrator
from app.adaptive_tutor.application.skill_mapper import (
    ConversationalSkillMapper,
    SemanticSkillRetriever,
)
from app.adaptive_tutor.infrastructure.assessment_evidence import (
    LedgerAssessmentEvidenceProvider,
)
from app.adaptive_tutor.infrastructure.composition import build_production_tutor_orchestrator
from app.adaptive_tutor.infrastructure.embeddings import (
    DEFAULT_E5_REVISION,
    SentenceTransformerE5EmbeddingModel,
)
from app.adaptive_tutor.infrastructure.provider_selection import select_tutor_llm_provider
from app.adaptive_tutor.infrastructure.semantic_verifier import (
    build_semantic_verifier_from_settings,
)
from app.adaptive_tutor.infrastructure.skill_taxonomy import XlsxSkillTaxonomyCatalog
from app.adaptive_tutor.infrastructure.tutor_assessment import (
    SqlAlchemyTutorAssessmentRepository,
)
from app.config import Settings
from app.curriculum.infrastructure.embeddings import E5CurriculumEmbedder
from app.curriculum.infrastructure.hybrid_retriever import HybridCurriculumRetriever
from app.curriculum.infrastructure.pgvector_index import CurriculumVectorIndex
from app.knowledge_tracing.domain.feature_spec import FeatureSpec, load_feature_spec
from app.knowledge_tracing.infrastructure.ml.service import KnowledgeModel

REPOSITORY_ROOT = Path(__file__).resolve().parents[4]


def _csv(value: str) -> frozenset[str]:
    return frozenset(item.strip() for item in value.split(",") if item.strip())


def validate_production_tutor_settings(settings: Settings) -> None:
    if settings.tutor_api_mode != "production":
        raise ValueError("TUTOR_API_MODE must be production")
    if not settings.tutor_production_composition_enabled:
        raise ValueError("TUTOR_PRODUCTION_COMPOSITION_ENABLED must be true")
    if not settings.tutor_production_generation_authorized:
        raise ValueError("the configured generation provider is not authorized for production")
    if settings.tutor_llm_provider.strip().casefold() in {"", "fake"}:
        raise ValueError("production requires a configured non-simulated generation provider")
    if not settings.tutor_semantic_verifier_enabled:
        raise ValueError("the production semantic verifier is disabled")
    if not settings.tutor_semantic_verifier_independent:
        raise ValueError("the semantic verifier independence assertion is required")
    if not _csv(settings.tutor_production_scorer_sources):
        raise ValueError("at least one approved production scorer source is required")
    if not _csv(settings.tutor_production_severity_policy_versions):
        raise ValueError("at least one approved production severity policy is required")
    if settings.tutor_production_session_minutes < 1:
        raise ValueError("production Tutor session lifetime must be positive")


@lru_cache(maxsize=2)
def _static_resources(
    feature_spec_path: str,
    model_weights_path: str,
) -> tuple[ConversationalSkillMapper, FeatureSpec, KnowledgeModel, frozenset[str]]:
    nodes = XlsxSkillTaxonomyCatalog(REPOSITORY_ROOT / "docs/skill_nodes.xlsx").load()
    valid_skill_ids = frozenset(node.skill_id for node in nodes)
    mapper = ConversationalSkillMapper(
        SemanticSkillRetriever(
            nodes,
            SentenceTransformerE5EmbeddingModel(local_files_only=True),
        )
    )
    feature_spec = load_feature_spec(feature_spec_path)
    estimator = KnowledgeModel.load(model_weights_path, feature_spec)
    return mapper, feature_spec, estimator, valid_skill_ids


def build_configured_production_tutor_orchestrator(
    settings: Settings,
    session: Session,
) -> TutorOrchestrator:
    """Build only after every production delivery gate is explicitly configured."""

    validate_production_tutor_settings(settings)
    mapper, feature_spec, estimator, valid_skill_ids = _static_resources(
        settings.feature_spec_path,
        settings.model_weights_path,
    )
    provider = select_tutor_llm_provider(settings)
    verifier = build_semantic_verifier_from_settings(
        settings,
        generator_provider_name=provider.name,
    )
    assessments = LedgerAssessmentEvidenceProvider(
        SqlAlchemyTutorAssessmentRepository(session),
        valid_skill_ids=valid_skill_ids,
        eligible_scorer_sources=_csv(settings.tutor_production_scorer_sources),
        eligible_severity_policy_versions=_csv(settings.tutor_production_severity_policy_versions),
        controlled_research=False,
    )
    return build_production_tutor_orchestrator(
        session=session,
        skill_mapper=mapper,
        skill_mapper_source=EvidenceSource(
            source_id=f"skill-mapper:e5:{DEFAULT_E5_REVISION}:canonical-taxonomy",
            origin=EvidenceOrigin.REAL,
        ),
        estimator=estimator,
        feature_spec=feature_spec,
        valid_skill_ids=valid_skill_ids,
        curriculum_retriever=HybridCurriculumRetriever(
            CurriculumVectorIndex(session),
            E5CurriculumEmbedder(local_files_only=True),
        ),
        llm_provider=provider,
        semantic_verifier=verifier,
        assessment_provider=assessments,
        authorized_generation_providers={provider.name},
    )

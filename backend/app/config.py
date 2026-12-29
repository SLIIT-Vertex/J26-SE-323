from functools import lru_cache
from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "MindBridge API"
    api_v1_prefix: str = "/api/v1"
    database_url: str
    frontend_origin: str = "http://localhost:5173"

    # Knowledge tracing: storage for question images, papers and photos.
    storage_backend: str = "local"  # local | s3
    local_storage_dir: str = "./data/storage"
    s3_bucket: str = ""
    s3_region: str = ""
    s3_question_prefix: str = ""
    signed_url_seconds: int = 600
    # Generated papers (PDFs) are written here. Kept apart from the question images because
    # the question bank is only read, while papers need write access.
    paper_storage_backend: str = "local"  # local | s3
    # A child can ask for the weekly paper only this many days after joining, so that there is
    # some play history to build it from. 0 turns the rule off (useful when testing).
    paper_min_days_after_joining: int = 7
    # What "Make this week's paper" asks for when it does not say: "auto" lets the planner choose (a
    # first check-up paper while the child has too little history), "practice" always builds the paper
    # weighted by what the model knows (for demos and trials), "diagnostic" always the check-up.
    paper_default_mode: Literal["auto", "practice", "diagnostic"] = "auto"

    # Read the game's new scored answers into the knowledge model right before it is asked (mastery,
    # weekly paper), so nothing has to be run by hand. Off by default. Only records the game has released
    # for models are read. game_evidence_include_development ALSO reads development and test records:
    # for a local development database only, never a shared or real one.
    game_evidence_auto_read: bool = False
    game_evidence_include_development: bool = False

    # Photos of answered pages (and the question crops) are deleted this many days after upload
    # by scripts/delete_old_photos.py. A page's photos go sooner (7 days) once the parent has
    # opened its report.
    photo_retention_days: int = 30

    # Knowledge tracing: model and feature spec.
    model_weights_path: str = (
        "app/knowledge_tracing/infrastructure/ml/weights/mindbridge_dkt_mixed_v3.pt"
    )
    feature_spec_path: str = "../shared/feature_spec.json"

    # Knowledge tracing: vision provider used to read answered paper pages.
    vision_provider: str = "mock"  # mock | gemini | openai
    gemini_api_key: str = ""
    gemini_model: str = ""
    vision_second_provider: str = (
        ""  # optional second opinion: mock | gemini | openai (empty = off)
    )
    gemini_base_url: str = "https://generativelanguage.googleapis.com"
    gemini_max_output_tokens: int = 1024
    # The OpenAI reader (VISION_PROVIDER=openai). There is no default model: name the one you chose.
    openai_api_key: str = ""
    openai_model: str = ""
    openai_base_url: str = "https://api.openai.com/v1"  # or any server with the same protocol
    openai_max_output_tokens: int = 4096  # a thinking model spends part of this before it answers
    openai_image_detail: str = "high"  # low | high | auto: handwriting needs high
    openai_reasoning_effort: str = (
        ""  # empty = not sent; only some models accept it (low, medium...)
    )
    openai_temperature: str = ""  # empty = not sent, the model's own default is used
    # reader_unsure: the parent only sees what the reader could not make sense of.
    # strict: every doubt of the rules also goes to the parent.
    grading_review_policy: str = "reader_unsure"
    # Read a question again when a part came back blank, so one missed pencil mark is not marked
    # as "left blank". Costs one more reader call per blank question.
    grading_recheck_blanks: bool = True
    vision_confidence_min: float = 0.60
    vision_concurrency: int = 3
    vision_timeout_seconds: int = 90

    # Adaptive Tutor: explicit generation provider selection.
    tutor_llm_provider: str = ""  # fake | openai | gemini; blank is intentionally invalid
    tutor_openai_api_key: str = ""
    tutor_openai_model: str = ""
    tutor_openai_timeout_seconds: float = 30.0
    tutor_openai_max_output_tokens: int = 512
    tutor_openai_reasoning_effort: str = "medium"
    # Active research skill mapping uses the same pinned OpenAI project/model as generation.
    tutor_skill_mapper_provider: str = "openai"
    tutor_skill_mapper_max_output_tokens: int = 768
    tutor_skill_mapper_reasoning_effort: str = "low"
    tutor_gemini_api_key: str = ""
    tutor_gemini_model: str = ""
    tutor_gemini_timeout_seconds: float = 30.0
    tutor_gemini_max_output_tokens: int = 512
    tutor_gemini_temperature: float = 0.2
    # Gemini 3.x: blank sends no thinking_config (provider default); LOW keeps latency bounded.
    tutor_gemini_thinking_level: str = ""  # blank | MINIMAL | LOW | MEDIUM | HIGH

    # Adaptive Tutor API: every delivery mode is explicit and fail-closed.
    # internal-shadow is application-only and has no HTTP route; production also
    # requires authentication and all production composition gates below.
    tutor_api_mode: Literal[
        "disabled", "synthetic-demo", "internal-shadow", "research-local", "production"
    ] = "disabled"
    tutor_demo_access_key: str = ""
    tutor_demo_session_minutes: int = 30
    tutor_research_access_key: str = ""
    tutor_researcher_id: str = ""
    tutor_research_composition_enabled: bool = False
    tutor_pp1_experimental_demo_enabled: bool = False
    # Comma-separated provider adapter names, not model aliases. Research mode requires
    # `openai-responses`; an empty list always fails closed.
    tutor_research_authorized_generation_providers: str = ""
    tutor_research_severity_policy_versions: str = ""
    tutor_research_trusted_question: str = ""
    tutor_research_trusted_answers_json: str = ""
    tutor_research_trusted_answer_provenance: str = ""
    tutor_semantic_verifier_enabled: bool = False
    tutor_semantic_verifier_provider: str = ""
    tutor_semantic_verifier_api_key: str = ""
    tutor_semantic_verifier_base_url: str = ""
    tutor_semantic_verifier_model: str = ""
    tutor_semantic_verifier_version: str = ""
    tutor_semantic_verifier_timeout_seconds: float = 30.0
    tutor_semantic_verifier_independent: bool = False

    # Adaptive Tutor production delivery. Authentication tokens are issued by app.identity
    # (sign-in) and verified here.
    tutor_production_composition_enabled: bool = False
    tutor_production_generation_authorized: bool = False
    tutor_production_scorer_sources: str = ""
    tutor_production_severity_policy_versions: str = ""
    tutor_auth_jwt_secret: SecretStr = SecretStr("")
    tutor_auth_jwt_issuer: str = ""
    tutor_auth_jwt_audience: str = ""
    tutor_auth_clock_skew_seconds: int = 30
    # Sign-in (app.identity). Tokens are signed with the tutor_auth_jwt_* values above, so the
    # Tutor accepts them too.
    auth_access_token_minutes: int = 15
    auth_refresh_token_days: int = 30
    auth_max_failed_attempts: int = 5
    auth_lockout_minutes: int = 15
    tutor_production_session_minutes: int = 30
    tutor_production_session_rate_limit: int = 10
    tutor_production_session_rate_window_seconds: int = 3600
    tutor_production_message_rate_limit: int = 20
    tutor_production_message_rate_window_seconds: int = 60

    # The research dashboard shows model internals and answers. It also needs the
    # development-only researcher principal; set false to remove its routes entirely.
    research_dashboard_enabled: bool = True

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()

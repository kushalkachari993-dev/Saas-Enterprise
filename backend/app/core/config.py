from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "TradeOS API"
    environment: str = "development"
    database_url: str
    jwt_secret: str
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 1440
    auth_cookie_name: str = "tradeos_access_token"
    auth_cookie_secure: bool = False
    auth_cookie_samesite: str = "lax"
    csrf_cookie_name: str = "tradeos_csrf_token"
    csrf_header_name: str = "x-csrf-token"
    csrf_cookie_secure: bool = False
    csrf_enabled: bool = True
    redis_url: str | None = None
    rate_limit_backend: str = "memory"
    ai_rate_limit_backend: str = "memory"
    job_queue_backend: str = "database"
    job_queue_name: str = "tradeos:jobs"
    cors_origins: str = "http://localhost:3000,http://localhost:4173,http://localhost:4174,http://127.0.0.1:4173,http://127.0.0.1:4174"
    ai_provider: str = "mock"
    openai_api_key: str | None = None
    openai_model: str = "gpt-5.5"
    openai_timeout_seconds: int = 20
    notification_delivery_provider: str = "mock"
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_from_email: str | None = None
    smtp_use_tls: bool = True
    smtp_timeout_seconds: int = 20
    rate_limit_enabled: bool = True
    rate_limit_general_per_minute: int = 600
    rate_limit_auth_per_minute: int = 120
    rate_limit_write_per_minute: int = 240
    rate_limit_trusted_proxy: bool = False
    ai_rate_limit_enabled: bool = True
    ai_rate_limit_per_user_per_hour: int = 30
    ai_rate_limit_per_tenant_per_day: int = 200

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def validate_production(self) -> None:
        if self.environment == "production" and self.jwt_secret == "change-this-in-production":
            raise ValueError("JWT_SECRET must be changed in production")
        if self.environment == "production" and len(self.jwt_secret) < 32:
            raise ValueError("JWT_SECRET must be at least 32 characters in production")
        if self.auth_cookie_samesite not in {"lax", "strict", "none"}:
            raise ValueError("AUTH_COOKIE_SAMESITE must be one of: lax, strict, none")
        if self.environment == "production" and self.auth_cookie_secure is False:
            raise ValueError("AUTH_COOKIE_SECURE must be true in production")
        if self.auth_cookie_samesite == "none" and self.auth_cookie_secure is False:
            raise ValueError("AUTH_COOKIE_SECURE must be true when AUTH_COOKIE_SAMESITE=none")
        if self.environment == "production" and self.csrf_enabled is False:
            raise ValueError("CSRF_ENABLED must remain true in production")
        if self.environment == "production" and self.csrf_cookie_secure is False:
            raise ValueError("CSRF_COOKIE_SECURE must be true in production")
        for name in ["rate_limit_backend", "ai_rate_limit_backend"]:
            value = getattr(self, name)
            if value not in {"memory", "redis"}:
                raise ValueError(f"{name.upper()} must be memory or redis")
        if self.job_queue_backend not in {"database", "redis"}:
            raise ValueError("JOB_QUEUE_BACKEND must be database or redis")
        if self.environment == "production" and self.rate_limit_backend != "redis":
            raise ValueError("RATE_LIMIT_BACKEND must be redis in production")
        if self.environment == "production" and self.ai_rate_limit_backend != "redis":
            raise ValueError("AI_RATE_LIMIT_BACKEND must be redis in production")
        if self.environment == "production" and self.job_queue_backend != "redis":
            raise ValueError("JOB_QUEUE_BACKEND must be redis in production")
        if "redis" in {self.rate_limit_backend, self.ai_rate_limit_backend, self.job_queue_backend} and not self.redis_url:
            raise ValueError("REDIS_URL is required when any Redis backend is enabled")
        if self.environment == "production" and self.ai_provider == "openai" and not self.openai_api_key:
            raise ValueError("OPENAI_API_KEY is required when AI_PROVIDER=openai in production")
        if self.environment == "production" and self.notification_delivery_provider == "smtp":
            missing = [name for name in ["smtp_host", "smtp_from_email"] if not getattr(self, name)]
            if missing:
                raise ValueError(f"SMTP delivery requires: {', '.join(missing)}")
        if self.environment == "production" and self.rate_limit_enabled is False:
            raise ValueError("RATE_LIMIT_ENABLED must remain true in production")
        if self.environment == "production" and self.ai_rate_limit_enabled is False:
            raise ValueError("AI_RATE_LIMIT_ENABLED must remain true in production")


settings = Settings()
settings.validate_production()

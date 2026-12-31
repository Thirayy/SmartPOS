from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.database import SessionLocal, engine
from app.core.config import settings
from app.core.health import register_exception_handlers, router as health_router
from app.core.logging_middleware import RequestContextMiddleware
from app.core.rate_limit import RateLimitMiddleware

# Import semua router aplikasi
from app.auth.router import router as auth_router
from app.audit.router import router as audit_router
from app.businesses.router import router as businesses_router
from app.members.router import router as members_router
from app.products.router import router as products_router
from app.expenses.router import router as expenses_router
from app.reports.router import router as reports_router
from app.ai.router import router as ai_router
from app.ai.ingest import ensure_hcb_schema
from app.sales.router import router as sales_router
from app.shifts.router import router as shifts_router
from app.businesses.models import Business
from app.members.models import ROLE_OWNER, BusinessMember
from app.products.options_router import router as product_options_router

def _backfill_owner_memberships() -> None:
    with SessionLocal() as db:
        for business in db.query(Business).all():
            existing = (
                db.query(BusinessMember)
                .filter(
                    BusinessMember.business_id == business.id,
                    BusinessMember.user_id == business.owner_user_id,
                )
                .first()
            )
            if existing is None:
                db.add(
                    BusinessMember(
                        business_id=business.id,
                        user_id=business.owner_user_id,
                        role=ROLE_OWNER,
                        is_active=True,
                    )
                )
        db.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    with engine.begin() as connection:
        ensure_hcb_schema(connection)
    _backfill_owner_memberships()
    yield


app = FastAPI(
    title=f"{settings.PROJECT_NAME} API",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for router in (
    auth_router,
    audit_router,
    businesses_router,
    members_router,
    products_router,
    product_options_router,
    expenses_router,
    reports_router,
    ai_router,
    sales_router,
    shifts_router,
):
    app.include_router(router, prefix="/api/v1")


app.add_middleware(RateLimitMiddleware)
app.add_middleware(RequestContextMiddleware)
register_exception_handlers(app)
app.include_router(health_router, prefix="/api/v1")


@app.get("/")
def read_root():
    return {"message": "Welcome to SmartPOS API", "version": "2.0.0", "status": "active"}
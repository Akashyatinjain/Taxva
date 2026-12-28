from sqlalchemy import create_engine, event
from sqlalchemy.engine import make_url
from sqlalchemy.orm import declarative_base
from sqlalchemy.orm import sessionmaker
from .config import settings

def build_engine(raw_url: str):
    url_obj = make_url(raw_url)
    if url_obj.drivername in {"postgres", "postgresql"}:
        url_obj = url_obj.set(drivername="postgresql+psycopg")

    if url_obj.get_backend_name() == "sqlite":
        created = create_engine(url_obj, connect_args={"check_same_thread": False})

        @event.listens_for(created, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

        return created

    connect_args = {"connect_timeout": 10} if url_obj.get_backend_name() == "postgresql" else {}
    return create_engine(
        url_obj,
        pool_pre_ping=True,
        pool_recycle=300,
        pool_size=5,
        max_overflow=10,
        pool_timeout=30,
        connect_args=connect_args,
    )


database_url = make_url(settings.DATABASE_URL)
if database_url.drivername in {"postgres", "postgresql"}:
    database_url = database_url.set(drivername="postgresql+psycopg")

engine = build_engine(settings.DATABASE_URL)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

# Dependency
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

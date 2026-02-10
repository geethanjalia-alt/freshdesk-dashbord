"""
Application config. Loads from config.ini and optionally .env (env overrides ini).
Do not commit .env or real api_key in config.ini; use config.ini.example and .env.example as templates.
"""
import os
from pathlib import Path
from configparser import ConfigParser

from dotenv import load_dotenv

_BASE_DIR = Path(__file__).resolve().parent

# Load .env so env vars can override config.ini
load_dotenv(dotenv_path=_BASE_DIR / ".env")

# Load config.ini
_parser = ConfigParser()
_config_ini = _BASE_DIR / "config.ini"
if _config_ini.exists():
    _parser.read(_config_ini)

def _get(section: str, key: str, default: str = "") -> str:
    if _parser.has_section(section) and _parser.has_option(section, key):
        return _parser.get(section, key).strip()
    return default.strip()

# Freshdesk API: config.ini first, then env (env overrides for api_key)
FRESHDESK_DOMAIN = os.getenv("FRESHDESK_DOMAIN") or _get("freshdesk", "domain") or "increff"
FRESHDESK_API_KEY = (
    os.getenv("FRESHDESK_API_KEY")
    or _get("freshdesk", "api_key")
).strip()

if not FRESHDESK_API_KEY:
    raise ValueError(
        "FRESHDESK_API_KEY is not set. Set it in config.ini [freshdesk] api_key or in .env (see config.ini.example / .env.example)."
    )

BASE_URL = f"https://{FRESHDESK_DOMAIN}.freshdesk.com/api/v2"

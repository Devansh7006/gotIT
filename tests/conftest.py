import os
import shutil
import tempfile
from pathlib import Path
import pytest

import config
from db import init_db

@pytest.fixture(scope="session", autouse=True)
def isolated_test_databases():
    """
    Session-level autouse fixture that isolates pytest execution into
    temporary copies of lostfound.db and completed.db.
    Guarantees that test executions never mutate or delete production data.
    """
    temp_dir = tempfile.mkdtemp(prefix="gla_test_dbs_")
    orig_main = config.MAIN_DB_PATH
    orig_comp = config.COMPLETED_DB_PATH

    test_main = Path(temp_dir) / "test_lostfound.db"
    test_comp = Path(temp_dir) / "test_completed.db"

    # If production DB exists, copy as a snapshot for tests
    if orig_main.exists():
        shutil.copy2(orig_main, test_main)
    if orig_comp.exists():
        shutil.copy2(orig_comp, test_comp)

    # Point runtime config to temporary test databases
    config.MAIN_DB_PATH = test_main
    config.COMPLETED_DB_PATH = test_comp

    init_db()

    yield

    # Restore production paths
    config.MAIN_DB_PATH = orig_main
    config.COMPLETED_DB_PATH = orig_comp
    try:
        shutil.rmtree(temp_dir, ignore_errors=True)
    except Exception:
        pass

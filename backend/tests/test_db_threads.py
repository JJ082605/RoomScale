import threading

from roombuilder.storage import db


def test_connection_usable_and_closable_from_another_thread(tmp_path):
    # FastAPI runs a sync generator dependency's setup, the endpoint, and the
    # teardown in threadpool calls that may land on different threads.
    holder = {}
    t = threading.Thread(target=lambda: holder.setdefault("conn", db.connect(tmp_path)))
    t.start()
    t.join()
    conn = holder["conn"]
    db.set_setting(conn, "units", "in")
    assert db.get_setting(conn, "units") == "in"
    conn.close()


def test_concurrent_settings_and_providers_requests(client):
    from concurrent.futures import ThreadPoolExecutor

    paths = ["/api/settings", "/api/providers"] * 20
    with ThreadPoolExecutor(max_workers=8) as pool:
        codes = list(pool.map(lambda p: client.get(p).status_code, paths))
    assert codes == [200] * len(paths)

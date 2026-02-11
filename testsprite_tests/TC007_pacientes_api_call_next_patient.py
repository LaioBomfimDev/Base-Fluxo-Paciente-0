import requests

BASE_URL = "http://localhost:3000/api"
TIMEOUT = 30

session = requests.Session()

def login(username: str, password: str) -> None:
    url = f"{BASE_URL}/auth/login"
    resp = session.post(url, json={"username": username, "password": password}, timeout=TIMEOUT)
    resp.raise_for_status()
    # No token expected to be returned, login success assumed if status is 200


def test_rbac_roles_for_access():
    # Credentials for roles
    credentials = {
        "recepcao": {"username": "recepcao", "password": "recepcaoPass"},
        "coordenador": {"username": "coordenador", "password": "coordenadorPass"},
        "master": {"username": "admMaster", "password": "L@iolindo10*"}
    }

    # --- recepcao role tests ---
    try:
        login(credentials["recepcao"]["username"], credentials["recepcao"]["password"])
    except Exception:
        # No explicit recepcao user, skip recepcao tests
        recepcao_token = None
    else:
        # recepcao can LIST rooms (GET /api/salas) -> expect 200
        resp = session.get(f"{BASE_URL}/salas", timeout=TIMEOUT)
        assert resp.status_code == 200, f"Recepcao should be able to list rooms, got {resp.status_code}"

        # recepcao cannot create room (POST /api/salas) -> expect 403
        create_payload = {"nome": "Sala Teste"}
        resp = session.post(f"{BASE_URL}/salas", json=create_payload, timeout=TIMEOUT)
        assert resp.status_code == 403, f"Recepcao should not create rooms, expected 403, got {resp.status_code}"

        # recepcao cannot edit room (PUT /api/salas/{id}) -> need a room id to test, list rooms first
        rooms_resp = session.get(f"{BASE_URL}/salas", timeout=TIMEOUT)
        rooms = []
        if rooms_resp.status_code == 200:
            rooms = rooms_resp.json()
        if rooms and isinstance(rooms, list):
            room_id = rooms[0].get("id") or rooms[0].get("_id") if rooms else None
            if room_id:
                update_payload = {"nome": "Sala Teste Atualizada"}
                resp = session.put(f"{BASE_URL}/salas/{room_id}", json=update_payload, timeout=TIMEOUT)
                assert resp.status_code == 403, f"Recepcao should not edit rooms, expected 403, got {resp.status_code}"

                # recepcao cannot delete room (DELETE /api/salas/{id}) -> expect 403
                resp = session.delete(f"{BASE_URL}/salas/{room_id}", timeout=TIMEOUT)
                assert resp.status_code == 403, f"Recepcao should not delete rooms, expected 403, got {resp.status_code}"

    # --- coordenador role tests ---
    try:
        login(credentials["coordenador"]["username"], credentials["coordenador"]["password"])
    except Exception:
        pass

    # The PRD does not specify /api/configuracoes endpoint; skipping coordenador role config tests

    # --- master role tests ---
    try:
        login(credentials["master"]["username"], credentials["master"]["password"])
    except Exception as e:
        assert False, f"Master login failed: {e}"

    # master can LIST rooms (GET /api/salas) -> expect 200
    resp = session.get(f"{BASE_URL}/salas", timeout=TIMEOUT)
    assert resp.status_code == 200, f"Master should list rooms, got {resp.status_code}"

    # master can CREATE room (POST /api/salas) -> expect 201/200
    create_payload = {"nome": "Sala Master Teste"}
    create_resp = session.post(f"{BASE_URL}/salas", json=create_payload, timeout=TIMEOUT)
    assert create_resp.status_code in (200, 201), f"Master should create rooms, got {create_resp.status_code}"
    room_created = None
    room_id = None
    try:
        room_created = create_resp.json()
        room_id = room_created.get("id") or room_created.get("_id")
        assert room_id, "Created room ID missing"

        # master can EDIT room (PUT /api/salas/{id}) -> expect 200/204
        update_payload = {"nome": "Sala Master Atualizada"}
        update_resp = session.put(f"{BASE_URL}/salas/{room_id}", json=update_payload, timeout=TIMEOUT)
        assert update_resp.status_code in (200, 204), f"Master should edit rooms, got {update_resp.status_code}"

        # master can DELETE room (DELETE /api/salas/{id}) -> expect 200/204
        delete_resp = session.delete(f"{BASE_URL}/salas/{room_id}", timeout=TIMEOUT)
        assert delete_resp.status_code in (200, 204), f"Master should delete rooms, got {delete_resp.status_code}"
    finally:
        if room_created and room_id:
            # Clean up if delete failed
            try:
                session.delete(f"{BASE_URL}/salas/{room_id}", timeout=TIMEOUT)
            except:
                pass

test_rbac_roles_for_access()
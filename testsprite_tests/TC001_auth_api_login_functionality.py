import requests
import base64

BASE_URL = "http://localhost:3000/api"
TIMEOUT = 30

def get_auth_header(username, password):
    token = base64.b64encode(f"{username}:{password}".encode()).decode()
    return {"Authorization": f"Basic {token}"}

def login(username, password):
    url = f"{BASE_URL}/auth/login"
    payload = {"username": username, "password": password}
    headers = {"Content-Type": "application/json"}
    resp = requests.post(url, json=payload, headers=headers, timeout=TIMEOUT)
    return resp

def test_rbac_roles_access_control():
    # Credentials for roles (assuming from problem context)
    roles_credentials = {
        "recepcao": {"username": "recepcaoUser", "password": "recepcaoPass"},
        "coordenador": {"username": "coordUser", "password": "coordPass"},
        "master": {"username": "admMaster", "password": "L@iolindo10*"},
    }

    # 1. RECEPCAO role tests
    # Login recepcao user
    resp = login(**roles_credentials["recepcao"])
    assert resp.status_code == 200, f"Recepcao login failed with status {resp.status_code}"
    token_recepcao = resp.json().get("token")
    assert token_recepcao, "Recepcao login response missing token"
    headers_recepcao = {"Authorization": f"Bearer {token_recepcao}"}

    # Recepcao CAN LIST rooms (GET /api/salas)
    resp = requests.get(f"{BASE_URL}/salas", headers=headers_recepcao, timeout=TIMEOUT)
    assert resp.status_code == 200, f"Recepcao should be able to list rooms, got {resp.status_code}"

    # Recepcao CANNOT create room (POST)
    new_room = {"nome": "Sala Teste"}
    resp = requests.post(f"{BASE_URL}/salas", json=new_room, headers=headers_recepcao, timeout=TIMEOUT)
    assert resp.status_code == 403, f"Recepcao creating room should be forbidden, got {resp.status_code}"

    # Recepcao CANNOT edit room (PUT)
    # To test update, first get a room id from listing if any
    rooms = resp.json() if resp.status_code == 200 else []
    room_id = None
    if resp.status_code == 200 and isinstance(rooms, list) and rooms:
        room_id = rooms[0].get("id")
    else:
        # Try to list rooms again with GET to get a room id
        resp_rooms = requests.get(f"{BASE_URL}/salas", headers=headers_recepcao, timeout=TIMEOUT)
        if resp_rooms.status_code == 200 and resp_rooms.json():
            room_id = resp_rooms.json()[0].get("id")
    if room_id:
        resp = requests.put(f"{BASE_URL}/salas/{room_id}", json={"nome": "Edit Nome"}, headers=headers_recepcao, timeout=TIMEOUT)
        assert resp.status_code == 403, f"Recepcao editing room should be forbidden, got {resp.status_code}"

    # Recepcao CANNOT delete room (DELETE)
    if room_id:
        resp = requests.delete(f"{BASE_URL}/salas/{room_id}", headers=headers_recepcao, timeout=TIMEOUT)
        assert resp.status_code == 403, f"Recepcao deleting room should be forbidden, got {resp.status_code}"

    # 2. COORDENADOR role tests
    resp = login(**roles_credentials["coordenador"])
    assert resp.status_code == 200, f"Coordenador login failed with status {resp.status_code}"
    token_coord = resp.json().get("token")
    assert token_coord, "Coordenador login response missing token"
    headers_coord = {"Authorization": f"Bearer {token_coord}"}

    # Coordenador cannot edit 'nome_clinica' or 'mensagem_tv' in /api/configuracoes
    # First, get current config to know other editable keys
    resp = requests.get(f"{BASE_URL}/configuracoes", headers=headers_coord, timeout=TIMEOUT)
    assert resp.status_code == 200, f"Coordenador should be able to get configuracoes, got {resp.status_code}"
    current_config = resp.json()
    # Attempt to edit 'nome_clinica' -> expect 403
    resp = requests.put(f"{BASE_URL}/configuracoes", json={"nome_clinica": "New Clinic Name"}, headers=headers_coord, timeout=TIMEOUT)
    assert resp.status_code == 403, f"Coordenador editing 'nome_clinica' should be forbidden, got {resp.status_code}"
    # Attempt to edit 'mensagem_tv' -> expect 403
    resp = requests.put(f"{BASE_URL}/configuracoes", json={"mensagem_tv": "New Message"}, headers=headers_coord, timeout=TIMEOUT)
    assert resp.status_code == 403, f"Coordenador editing 'mensagem_tv' should be forbidden, got {resp.status_code}"
    # Attempt to edit other configurations (any key different from these two)
    editable_keys = list(current_config.keys()) if isinstance(current_config, dict) else []
    for key in editable_keys:
        if key not in ("nome_clinica", "mensagem_tv"):
            update_payload = {key: current_config[key]}
            resp = requests.put(f"{BASE_URL}/configuracoes", json=update_payload, headers=headers_coord, timeout=TIMEOUT)
            # Either 200 or 204 is acceptable for successful update
            assert resp.status_code in (200, 204), f"Coordenador should be able to edit config key '{key}', got {resp.status_code}"
            break  # test only one editable key

    # 3. MASTER role tests
    resp = login(**roles_credentials["master"])
    assert resp.status_code == 200, f"Master login failed with status {resp.status_code}"
    token_master = resp.json().get("token")
    assert token_master, "Master login response missing token"
    headers_master = {"Authorization": f"Bearer {token_master}"}

    # Master can create room
    room_data = {"nome": "Sala Master Test"}
    resp = requests.post(f"{BASE_URL}/salas", json=room_data, headers=headers_master, timeout=TIMEOUT)
    assert resp.status_code in (200, 201), f"Master should be able to create room, got {resp.status_code}"
    room_id = resp.json().get("id")
    assert room_id, "Master create room response missing id"

    try:
        # Master can edit room
        resp = requests.put(f"{BASE_URL}/salas/{room_id}", json={"nome": "Sala Master Edit"}, headers=headers_master, timeout=TIMEOUT)
        assert resp.status_code in (200, 204), f"Master should be able to edit room, got {resp.status_code}"

        # Master can delete room
        resp = requests.delete(f"{BASE_URL}/salas/{room_id}", headers=headers_master, timeout=TIMEOUT)
        assert resp.status_code in (200, 204), f"Master should be able to delete room, got {resp.status_code}"

        # Master can edit 'nome_clinica' in /api/configuracoes
        resp_get_config = requests.get(f"{BASE_URL}/configuracoes", headers=headers_master, timeout=TIMEOUT)
        assert resp_get_config.status_code == 200, f"Master get configuracoes failed, got {resp_get_config.status_code}"
        current_config = resp_get_config.json()
        # update nome_clinica and mensagem_tv
        update_conf = {}
        update_conf["nome_clinica"] = current_config.get("nome_clinica", "Clinica Master Test") + " Updated"
        update_conf["mensagem_tv"] = current_config.get("mensagem_tv", "Mensagem Master Test") + " Updated"
        resp = requests.put(f"{BASE_URL}/configuracoes", json=update_conf, headers=headers_master, timeout=TIMEOUT)
        assert resp.status_code in (200, 204), f"Master should be able to edit 'nome_clinica' and 'mensagem_tv', got {resp.status_code}"

    finally:
        # Cleanup: delete room if still exists (in case delete failed above)
        if room_id:
            requests.delete(f"{BASE_URL}/salas/{room_id}", headers=headers_master, timeout=TIMEOUT)

test_rbac_roles_access_control()
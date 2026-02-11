import requests
from requests.auth import HTTPBasicAuth

BASE_URL = "http://localhost:3000"
TIMEOUT = 30

def login(username, password):
    url = f"{BASE_URL}/api/auth/login"
    payload = {
        "username": username,
        "password": password
    }
    resp = requests.post(url, json=payload, timeout=TIMEOUT)
    resp.raise_for_status()
    data = resp.json()
    token = data.get("token")
    assert token, "Login did not return a token"
    return token

def logout(token):
    url = f"{BASE_URL}/api/auth/logout"
    headers = {"Authorization": f"Bearer {token}"}
    resp = requests.post(url, headers=headers, timeout=TIMEOUT)
    resp.raise_for_status()
    return resp

def session_check(token=None):
    url = f"{BASE_URL}/api/auth/check"
    headers = {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    resp = requests.get(url, headers=headers, timeout=TIMEOUT)
    return resp

def salas_list(token):
    url = f"{BASE_URL}/api/salas"
    headers = {"Authorization": f"Bearer {token}"}
    resp = requests.get(url, headers=headers, timeout=TIMEOUT)
    return resp

def salas_create(token):
    url = f"{BASE_URL}/api/salas"
    headers = {"Authorization": f"Bearer {token}"}
    # Minimal payload for room creation
    payload = {"nome": "Teste Sala"}
    resp = requests.post(url, json=payload, headers=headers, timeout=TIMEOUT)
    return resp

def salas_edit(token, sala_id):
    url = f"{BASE_URL}/api/salas/{sala_id}"
    headers = {"Authorization": f"Bearer {token}"}
    payload = {"nome": "Nome Editado"}
    resp = requests.put(url, json=payload, headers=headers, timeout=TIMEOUT)
    return resp

def salas_delete(token, sala_id):
    url = f"{BASE_URL}/api/salas/{sala_id}"
    headers = {"Authorization": f"Bearer {token}"}
    resp = requests.delete(url, headers=headers, timeout=TIMEOUT)
    return resp

def configuracoes_get(token):
    url = f"{BASE_URL}/api/configuracoes"
    headers = {"Authorization": f"Bearer {token}"}
    resp = requests.get(url, headers=headers, timeout=TIMEOUT)
    resp.raise_for_status()
    return resp.json()

def configuracoes_edit(token, patch_data):
    url = f"{BASE_URL}/api/configuracoes"
    headers = {"Authorization": f"Bearer {token}"}
    resp = requests.put(url, json=patch_data, headers=headers, timeout=TIMEOUT)
    return resp

def test_auth_api_session_check():
    # Roles and credentials for test
    roles = {
        "recepcao": {"username": "recepcaoUser", "password": "recepcaoPass"},
        "coordenador": {"username": "coordUser", "password": "coordPass"},
        "master": {"username": "admMaster", "password": "L@iolindo10*"},
    }

    tokens = {}

    # Login all users
    for role, cred in roles.items():
        resp = requests.post(f"{BASE_URL}/api/auth/login", json={"username": cred["username"], "password": cred["password"]}, timeout=TIMEOUT)
        assert resp.status_code == 200, f"Login failed for role {role}"
        token = resp.json().get("token")
        assert token, f"No token returned for role {role}"
        tokens[role] = token

    # 1. Verify 'recepcao' role can LIST rooms (GET /api/salas)
    resp = salas_list(tokens["recepcao"])
    assert resp.status_code == 200, "'recepcao' should be able to LIST rooms"

    # 'recepcao' cannot create/edit/delete rooms; expect 403

    # To test edit/delete, first create a room with master
    sala_id = None
    try:
        # Create room with master to have a sala_id for edit/delete tests
        create_resp = salas_create(tokens["master"])
        assert create_resp.status_code == 201, "Master should be able to create room"
        sala = create_resp.json()
        sala_id = sala.get("id")
        assert sala_id, "Created room must have an id"

        # recepcao tries to create room
        create_resp = salas_create(tokens["recepcao"])
        assert create_resp.status_code == 403, "'recepcao' should NOT be able to create rooms"

        # recepcao tries to edit room
        edit_resp = salas_edit(tokens["recepcao"], sala_id)
        assert edit_resp.status_code == 403, "'recepcao' should NOT be able to edit rooms"

        # recepcao tries to delete room
        delete_resp = salas_delete(tokens["recepcao"], sala_id)
        assert delete_resp.status_code == 403, "'recepcao' should NOT be able to delete rooms"

    finally:
        if sala_id:
            # Clean up the created room - master deletes
            try:
                salas_delete(tokens["master"], sala_id)
            except Exception:
                pass

    # 2. Verify 'coordenador' role CANNOT edit 'nome_clinica' or 'mensagem_tv' in /api/configuracoes (403), but CAN edit other configs.

    # First get current configs with coordenador
    configs = configuracoes_get(tokens["coordenador"])

    # Prepare edits that should be forbidden
    forbidden_fields = ["nome_clinica", "mensagem_tv"]
    for field in forbidden_fields:
        patch_data = {field: "Teste Modificacao V" }
        resp = configuracoes_edit(tokens["coordenador"], patch_data)
        assert resp.status_code == 403, f"'coordenador' should NOT be able to edit '{field}'"

    # Prepare edit on other fields allowed
    allowed_fields = [k for k in configs.keys() if k not in forbidden_fields]
    if not allowed_fields:
        # If no other fields available, skip
        pass
    else:
        safe_field = allowed_fields[0]
        old_value = configs[safe_field]
        patch_data = {safe_field: "Valor Teste Edicao"}
        resp = configuracoes_edit(tokens["coordenador"], patch_data)
        if resp.status_code == 403:
            # In case server denies all edits, test expects it can edit others, so fail
            assert False, "'coordenador' should be able to edit fields other than forbidden ones"
        else:
            assert resp.status_code == 200, f"'coordenador' failed to edit allowed field '{safe_field}'"
            # Revert change
            revert = {safe_field: old_value}
            configuracoes_edit(tokens["coordenador"], revert)

    # 3. Verify 'master' role can do everything

    # Master can list rooms
    resp = salas_list(tokens["master"])
    assert resp.status_code == 200, "'master' should be able to list rooms"

    # Master can create room
    sala_id = None
    try:
        create_resp = salas_create(tokens["master"])
        assert create_resp.status_code == 201, "Master should be able to create rooms"
        created_room = create_resp.json()
        sala_id = created_room.get("id")
        assert sala_id, "Created room must have id"

        # Master can edit room
        edit_resp = salas_edit(tokens["master"], sala_id)
        assert edit_resp.status_code == 200, "Master should be able to edit rooms"

        # Master can delete room
        delete_resp = salas_delete(tokens["master"], sala_id)
        assert delete_resp.status_code == 200, "Master should be able to delete rooms"
        sala_id = None  # deleted, so reset

        # Master can edit 'nome_clinica' and 'mensagem_tv'
        patch_data = {"nome_clinica": "Clinica Teste Master", "mensagem_tv": "Mensagem Teste Master"}
        resp = configuracoes_edit(tokens["master"], patch_data)
        assert resp.status_code == 200, "Master should be able to edit 'nome_clinica' and 'mensagem_tv'"

    finally:
        # Cleanup just in case
        if sala_id:
            try:
                salas_delete(tokens["master"], sala_id)
            except Exception:
                pass

    # Also test session check endpoint for authenticated and unauthenticated users

    # Authenticated (master)
    resp = session_check(tokens["master"])
    assert resp.status_code == 200
    data = resp.json()
    assert data.get("authenticated") is True, "Authenticated user session check failed"

    # Unauthenticated (no token)
    resp = session_check()
    assert resp.status_code == 200
    data = resp.json()
    assert data.get("authenticated") is False, "Unauthenticated user session check failed"

    # Logout all users
    for token in tokens.values():
        r = requests.post(f"{BASE_URL}/api/auth/logout", headers={"Authorization": f"Bearer {token}"}, timeout=TIMEOUT)
        assert r.status_code == 200

test_auth_api_session_check()
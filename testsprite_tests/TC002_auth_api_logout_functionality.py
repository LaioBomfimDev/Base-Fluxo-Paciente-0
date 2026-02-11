import requests
from requests.auth import HTTPBasicAuth

BASE_URL = "http://localhost:3000"
TIMEOUT = 30

def test_auth_api_logout_rbac():
    session = requests.Session()

    roles = {
        "recepcao": {"username": "recepcao", "password": "recepcaoPass"},
        "coordenador": {"username": "coordenador", "password": "coordPass"},
        "master": {"username": "admMaster", "password": "L@iolindo10*"},
    }

    def login(username, password):
        resp = session.post(
            f"{BASE_URL}/api/auth/login",
            json={"username": username, "password": password},
            timeout=TIMEOUT,
        )
        resp.raise_for_status()
        return resp.cookies.get_dict()

    def logout():
        resp = session.post(f"{BASE_URL}/api/auth/logout", timeout=TIMEOUT)
        return resp

    # 1. Verify 'recepcao' role can LIST rooms (GET /api/salas) but CANNOT create/edit/delete (expect 403).

    # Login recepcao
    cookies = login(roles["recepcao"]["username"], roles["recepcao"]["password"])

    # Set session cookies
    session.cookies.update(cookies)

    # List rooms - should succeed (200)
    r = session.get(f"{BASE_URL}/api/salas", timeout=TIMEOUT)
    assert r.status_code == 200, f"Recepcao LIST rooms failed with status {r.status_code}"

    # Try to create room - expect 403
    r = session.post(f"{BASE_URL}/api/salas", json={"nome": "Sala Teste"}, timeout=TIMEOUT)
    assert r.status_code == 403, f"Recepcao CREATE room not forbidden, got {r.status_code}"

    # To test edit and delete we need a room to edit/delete. Create a room as master then test recepcao.

    # Logout recepcao before master login
    logout()

    # Login master to create a room
    cookies = login(roles["master"]["username"], roles["master"]["password"])
    session.cookies.update(cookies)
    create_res = session.post(f"{BASE_URL}/api/salas", json={"nome": "Sala RBAC Test"}, timeout=TIMEOUT)
    assert create_res.status_code == 201, f"Master failed to create room, got {create_res.status_code}"
    room_id = create_res.json().get("id")
    assert room_id is not None, "Created room has no ID"

    # Logout master
    logout()

    # Login recepcao again
    cookies = login(roles["recepcao"]["username"], roles["recepcao"]["password"])
    session.cookies.update(cookies)

    # Attempt to edit the created room - expect 403
    r = session.put(
        f"{BASE_URL}/api/salas/{room_id}",
        json={"nome": "Sala RBAC Test Edit"},
        timeout=TIMEOUT,
    )
    assert r.status_code == 403, f"Recepcao EDIT room not forbidden, got {r.status_code}"

    # Attempt to delete the created room - expect 403
    r = session.delete(f"{BASE_URL}/api/salas/{room_id}", timeout=TIMEOUT)
    assert r.status_code == 403, f"Recepcao DELETE room not forbidden, got {r.status_code}"

    # Logout recepcao
    logout()

    # 2. Verify 'coordenador' role CANNOT edit 'nome_clinica' or 'mensagem_tv' in /api/configuracoes (expect 403), but CAN edit other configs.

    # Login coordenador
    cookies = login(roles["coordenador"]["username"], roles["coordenador"]["password"])
    session.cookies.update(cookies)

    # First, fetch current configs to know what to edit
    r = session.get(f"{BASE_URL}/api/configuracoes", timeout=TIMEOUT)
    assert r.status_code == 200, f"Coordenador failed to GET configuracoes with status {r.status_code}"
    configs = r.json()

    # Try to update 'nome_clinica' - expect 403
    patch_nome_clinica = {"nome_clinica": "Clinica Atualizada"}
    r = session.put(f"{BASE_URL}/api/configuracoes", json=patch_nome_clinica, timeout=TIMEOUT)
    assert r.status_code == 403, f"Coordenador EDIT nome_clinica not forbidden, got {r.status_code}"

    # Try to update 'mensagem_tv' - expect 403
    patch_mensagem_tv = {"mensagem_tv": "Mensagem Atualizada"}
    r = session.put(f"{BASE_URL}/api/configuracoes", json=patch_mensagem_tv, timeout=TIMEOUT)
    assert r.status_code == 403, f"Coordenador EDIT mensagem_tv not forbidden, got {r.status_code}"

    # Try to update some other config keys - expect success (200)
    allowed_keys = [k for k in configs.keys() if k not in ("nome_clinica", "mensagem_tv")]
    if allowed_keys:
        patch_other = {allowed_keys[0]: configs[allowed_keys[0]]}
        # Change the value to test, if string append suffix, if number increment by 1, else keep as is
        val = patch_other[allowed_keys[0]]
        if isinstance(val, str):
            patch_other[allowed_keys[0]] = val + "_edited"
        elif isinstance(val, (int, float)):
            patch_other[allowed_keys[0]] = val + 1
        else:
            patch_other[allowed_keys[0]] = val
        r = session.put(f"{BASE_URL}/api/configuracoes", json=patch_other, timeout=TIMEOUT)
        assert r.status_code == 200, f"Coordenador EDIT other config failed with status {r.status_code}"

    # Logout coordenador
    logout()

    # 3. Verify 'master' role can do everything

    # Login master
    cookies = login(roles["master"]["username"], roles["master"]["password"])
    session.cookies.update(cookies)

    # Master can edit 'nome_clinica' - expect 200
    r = session.put(f"{BASE_URL}/api/configuracoes", json={"nome_clinica": "Clinica Master Edit"}, timeout=TIMEOUT)
    assert r.status_code == 200, f"Master EDIT nome_clinica failed with status {r.status_code}"

    # Master can edit 'mensagem_tv' - expect 200
    r = session.put(f"{BASE_URL}/api/configuracoes", json={"mensagem_tv": "Mensagem Master Edit"}, timeout=TIMEOUT)
    assert r.status_code == 200, f"Master EDIT mensagem_tv failed with status {r.status_code}"

    # Master can edit other configs (reuse previous logic)
    if allowed_keys:
        patch_other = {allowed_keys[0]: configs[allowed_keys[0]]}
        val = patch_other[allowed_keys[0]]
        if isinstance(val, str):
            patch_other[allowed_keys[0]] = val + "_master_edit"
        elif isinstance(val, (int, float)):
            patch_other[allowed_keys[0]] = val + 2
        else:
            patch_other[allowed_keys[0]] = val
        r = session.put(f"{BASE_URL}/api/configuracoes", json=patch_other, timeout=TIMEOUT)
        assert r.status_code == 200, f"Master EDIT other config failed with status {r.status_code}"

    # Master can create a room - expect 201
    create_room = session.post(f"{BASE_URL}/api/salas", json={"nome": "Sala Master"}, timeout=TIMEOUT)
    assert create_room.status_code == 201, f"Master CREATE room failed with status {create_room.status_code}"
    master_room_id = create_room.json().get("id")
    assert master_room_id is not None, "Master created room has no ID"

    # Master can edit the room - expect 200
    edit_room = session.put(
        f"{BASE_URL}/api/salas/{master_room_id}",
        json={"nome": "Sala Master Edit"},
        timeout=TIMEOUT,
    )
    assert edit_room.status_code == 200, f"Master EDIT room failed with status {edit_room.status_code}"

    # Master can delete the room - expect 204 or 200
    del_room = session.delete(f"{BASE_URL}/api/salas/{master_room_id}", timeout=TIMEOUT)
    assert del_room.status_code in (200, 204), f"Master DELETE room failed with status {del_room.status_code}"

    # Finally logout master
    logout()

    # Clean up created room by master from recepcao test if exists
    # Login master
    cookies = login(roles["master"]["username"], roles["master"]["password"])
    session.cookies.update(cookies)
    if room_id:
        session.delete(f"{BASE_URL}/api/salas/{room_id}", timeout=TIMEOUT)
    logout()

test_auth_api_logout_rbac()
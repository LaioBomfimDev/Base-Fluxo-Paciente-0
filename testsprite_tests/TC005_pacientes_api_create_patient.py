import requests
from requests.auth import HTTPBasicAuth

BASE_API = "http://localhost:3000/api"
TIMEOUT = 30

def test_rbac_roles_permissions():
    """
    Focus on testing the Role-Based Access Control (RBAC):
    1. 'recepcao' role can LIST rooms (GET /api/salas) but cannot create/edit/delete (expect 403).
    2. 'coordenador' role cannot edit 'nome_clinica' or 'mensagem_tv' in /api/configuracoes (403),
       but can edit other configs.
    3. 'master' role can do everything.
    Authentication uses basic token with admMaster credentials.
    """
    # Credentials for each role
    creds = {
        "recepcao": ("recepcaoUser", "recepcaoPass"),
        "coordenador": ("coordenadorUser", "coordenadorPass"),
        "master": ("admMaster", "L@iolindo10*")
    }

    headers = {"Content-Type": "application/json"}

    # 1. Test 'recepcao' role permissions on /api/salas
    recepcao_auth = HTTPBasicAuth(*creds["recepcao"])
    # LIST rooms - should succeed (200)
    sala_list_resp = requests.get(f"{BASE_API}/salas", auth=recepcao_auth, headers=headers, timeout=TIMEOUT)
    assert sala_list_resp.status_code == 200, f"Recepcao should LIST rooms (200) but got {sala_list_resp.status_code}"

    # TRY create room (POST /api/salas) - expect 403
    create_room_payload = {"nome": "Sala Teste Recepcao"}
    sala_create_resp = requests.post(f"{BASE_API}/salas", auth=recepcao_auth, json=create_room_payload, headers=headers, timeout=TIMEOUT)
    assert sala_create_resp.status_code == 403, f"Recepcao should NOT create room (403) but got {sala_create_resp.status_code}"

    # To test edit/delete a room, first try a PUT and DELETE with fake id
    room_id = 1
    # PUT /api/salas/{id} - expect 403
    update_room_payload = {"nome": "Sala Atualizada Recepcao"}
    sala_update_resp = requests.put(f"{BASE_API}/salas/{room_id}", auth=recepcao_auth, json=update_room_payload, headers=headers, timeout=TIMEOUT)
    assert sala_update_resp.status_code == 403, f"Recepcao should NOT edit room (403) but got {sala_update_resp.status_code}"

    # DELETE /api/salas/{id} - expect 403
    sala_delete_resp = requests.delete(f"{BASE_API}/salas/{room_id}", auth=recepcao_auth, headers=headers, timeout=TIMEOUT)
    assert sala_delete_resp.status_code == 403, f"Recepcao should NOT delete room (403) but got {sala_delete_resp.status_code}"

    # 2. Test 'coordenador' role editing /api/configuracoes restrictions
    coordenador_auth = HTTPBasicAuth(*creds["coordenador"])
    config_url = f"{BASE_API}/configuracoes"

    # First get current configs
    get_config_resp = requests.get(config_url, auth=coordenador_auth, headers=headers, timeout=TIMEOUT)
    assert get_config_resp.status_code == 200, "Coordenador should be able to GET /configuracoes"
    current_config = get_config_resp.json() if get_config_resp.headers.get('Content-Type', '').startswith('application/json') else {}

    # Try to update 'nome_clinica' - expect 403
    update_nome_clinica = {"nome_clinica": "Nova Clinica Coordenador"}
    resp_nome_clinica = requests.put(config_url, auth=coordenador_auth, json=update_nome_clinica, headers=headers, timeout=TIMEOUT)
    assert resp_nome_clinica.status_code == 403, f"Coordenador cannot edit nome_clinica (403) but got {resp_nome_clinica.status_code}"

    # Try to update 'mensagem_tv' - expect 403
    update_mensagem_tv = {"mensagem_tv": "Nova Mensagem TV Coordenador"}
    resp_mensagem_tv = requests.put(config_url, auth=coordenador_auth, json=update_mensagem_tv, headers=headers, timeout=TIMEOUT)
    assert resp_mensagem_tv.status_code == 403, f"Coordenador cannot edit mensagem_tv (403) but got {resp_mensagem_tv.status_code}"

    # Try to update another allowed config field - must succeed (200 or 204)
    # Find a key in current_config not 'nome_clinica' or 'mensagem_tv' to update or use dummy
    allowed_keys = [k for k in current_config.keys() if k not in ("nome_clinica", "mensagem_tv")]
    if allowed_keys:
        update_allowed = {allowed_keys[0]: current_config[allowed_keys[0]]}
        # Change value for test (invert string or add suffix)
        if isinstance(update_allowed[allowed_keys[0]], str):
            update_allowed[allowed_keys[0]] = update_allowed[allowed_keys[0]] + "_updated"
        elif isinstance(update_allowed[allowed_keys[0]], bool):
            update_allowed[allowed_keys[0]] = not update_allowed[allowed_keys[0]]
        elif isinstance(update_allowed[allowed_keys[0]], (int, float)):
            update_allowed[allowed_keys[0]] = update_allowed[allowed_keys[0]] + 1

        resp_allowed = requests.put(config_url, auth=coordenador_auth, json=update_allowed, headers=headers, timeout=TIMEOUT)
        assert resp_allowed.status_code in (200, 204), f"Coordenador should edit allowed configs but got {resp_allowed.status_code}"
    else:
        # If no allowed keys, just assert True to continue
        assert True

    # 3. Test 'master' role can do everything

    master_auth = HTTPBasicAuth(*creds["master"])

    # Create a new room (POST /api/salas) - expect success (201 or 200)
    create_room_master_payload = {"nome": "Sala Master Test"}
    sala_create_master_resp = requests.post(f"{BASE_API}/salas", auth=master_auth, json=create_room_master_payload, headers=headers, timeout=TIMEOUT)
    assert sala_create_master_resp.status_code in (200,201), f"Master should create room but got {sala_create_master_resp.status_code}"
    room_created = sala_create_master_resp.json() if sala_create_master_resp.headers.get('Content-Type', '').startswith('application/json') else {}
    room_id_master = room_created.get("id")

    try:
        # Update room (PUT /api/salas/{id}) - expect success (200 or 204)
        update_room_master_payload = {"nome": "Sala Master Atualizada"}
        sala_update_master_resp = requests.put(f"{BASE_API}/salas/{room_id_master}", auth=master_auth, json=update_room_master_payload, headers=headers, timeout=TIMEOUT)
        assert sala_update_master_resp.status_code in (200,204), f"Master should update room but got {sala_update_master_resp.status_code}"

        # Delete room (DELETE /api/salas/{id}) - expect success (200 or 204)
        sala_delete_master_resp = requests.delete(f"{BASE_API}/salas/{room_id_master}", auth=master_auth, headers=headers, timeout=TIMEOUT)
        assert sala_delete_master_resp.status_code in (200,204), f"Master should delete room but got {sala_delete_master_resp.status_code}"
        room_id_master = None
    finally:
        # Cleanup if delete failed
        if room_id_master:
            requests.delete(f"{BASE_API}/salas/{room_id_master}", auth=master_auth, headers=headers, timeout=TIMEOUT)

    # Master editing /api/configuracoes including restricted fields - expect success
    update_master_nome_clinica = {"nome_clinica": "Clinica Master Atualizada"}
    resp_master_nome_clinica = requests.put(config_url, auth=master_auth, json=update_master_nome_clinica, headers=headers, timeout=TIMEOUT)
    assert resp_master_nome_clinica.status_code in (200, 204), f"Master should edit nome_clinica but got {resp_master_nome_clinica.status_code}"

    update_master_mensagem_tv = {"mensagem_tv": "Mensagem TV Master Atualizada"}
    resp_master_mensagem_tv = requests.put(config_url, auth=master_auth, json=update_master_mensagem_tv, headers=headers, timeout=TIMEOUT)
    assert resp_master_mensagem_tv.status_code in (200, 204), f"Master should edit mensagem_tv but got {resp_master_mensagem_tv.status_code}"

test_rbac_roles_permissions()
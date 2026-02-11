import requests
from requests.auth import HTTPBasicAuth

BASE_URL = "http://localhost:3000/api"
TIMEOUT = 30

# Credentials for roles
USERS = {
    "recepcao": {"username": "recepcao", "password": "recepcaoPass"},
    "coordenador": {"username": "admCoord", "password": "CoordPass123"},
    "master": {"username": "admMaster", "password": "L@iolindo10*"},
}

def get_auth_headers(username, password):
    # Basic token auth as per instruction
    # Here we simulate basic auth with HTTPBasicAuth from requests
    return HTTPBasicAuth(username, password)

def test_pacientes_api_reset_daily_queue_rbac():
    # 1. Verify 'recepcao' role can LIST rooms (GET /api/salas) but CANNOT create/edit/delete (expect 403).
    recepcao_auth = get_auth_headers(USERS["recepcao"]["username"], USERS["recepcao"]["password"])
    # GET /api/salas - should succeed (200)
    salas_url = f"{BASE_URL}/salas"
    resp = requests.get(salas_url, auth=recepcao_auth, timeout=TIMEOUT)
    assert resp.status_code == 200, f"Recepcao GET /salas should succeed, got {resp.status_code}"

    # POST /api/salas - should fail with 403
    resp = requests.post(salas_url, json={"nome": "Sala Teste"}, auth=recepcao_auth, timeout=TIMEOUT)
    assert resp.status_code == 403, f"Recepcao POST /salas should be forbidden, got {resp.status_code}"

    # To test PUT and DELETE in /api/salas/{id} we need an existing sala ID.
    # Since recepcao cannot create sala, we must create a sala as master to use its ID for these tests.
    master_auth = get_auth_headers(USERS["master"]["username"], USERS["master"]["password"])
    create_sala_resp = requests.post(salas_url, json={"nome": "Sala para Teste"}, auth=master_auth, timeout=TIMEOUT)
    assert create_sala_resp.status_code == 201, f"Master should create sala successfully, got {create_sala_resp.status_code}"
    sala_id = create_sala_resp.json().get("id")
    assert sala_id is not None, "Created sala response missing 'id'"

    sala_id_url = f"{salas_url}/{sala_id}"
    # PUT /api/salas/{id} by recepcao should be 403
    resp = requests.put(sala_id_url, json={"nome": "Sala Novo Nome"}, auth=recepcao_auth, timeout=TIMEOUT)
    assert resp.status_code == 403, f"Recepcao PUT /salas/{sala_id} should be forbidden, got {resp.status_code}"

    # DELETE /api/salas/{id} by recepcao should be 403
    resp = requests.delete(sala_id_url, auth=recepcao_auth, timeout=TIMEOUT)
    assert resp.status_code == 403, f"Recepcao DELETE /salas/{sala_id} should be forbidden, got {resp.status_code}"

    # Clean up sala created by master
    del_resp = requests.delete(sala_id_url, auth=master_auth, timeout=TIMEOUT)
    assert del_resp.status_code == 204, f"Master should be able to delete sala, got {del_resp.status_code}"

    # 2. Verify 'coordenador' role CANNOT edit 'nome_clinica' or 'mensagem_tv' in /api/configuracoes (expect 403),
    #    but CAN edit other configs.
    coordenador_auth = get_auth_headers(USERS["coordenador"]["username"], USERS["coordenador"]["password"])
    configs_url = f"{BASE_URL}/configuracoes"

    # First, get current configs to know other fields to edit
    resp = requests.get(configs_url, auth=coordenador_auth, timeout=TIMEOUT)
    assert resp.status_code == 200, f"Coordenador GET /configuracoes should succeed, got {resp.status_code}"
    configs = resp.json()
    assert isinstance(configs, dict), "Configs response is not a dictionary"

    # Attempt to edit 'nome_clinica' -> 403 expected
    resp = requests.put(configs_url, json={"nome_clinica": "Nova Clinica"}, auth=coordenador_auth, timeout=TIMEOUT)
    assert resp.status_code == 403, f"Coordenador PUT /configuracoes editing 'nome_clinica' should be forbidden, got {resp.status_code}"

    # Attempt to edit 'mensagem_tv' -> 403 expected
    resp = requests.put(configs_url, json={"mensagem_tv": "Mensagem nova"}, auth=coordenador_auth, timeout=TIMEOUT)
    assert resp.status_code == 403, f"Coordenador PUT /configuracoes editing 'mensagem_tv' should be forbidden, got {resp.status_code}"

    # Attempt to edit other config (pick first key not nome_clinica or mensagem_tv)
    other_keys = [k for k in configs.keys() if k not in ["nome_clinica", "mensagem_tv"]]
    if other_keys:
        key_to_edit = other_keys[0]
        new_value = "valor teste"
        resp = requests.put(configs_url, json={key_to_edit: new_value}, auth=coordenador_auth, timeout=TIMEOUT)
        assert resp.status_code in (200,204), f"Coordenador should be able to edit other config '{key_to_edit}', got {resp.status_code}"
    else:
        # No other keys to test
        pass

    # 3. Verify 'master' role can do everything.
    # Test /api/pacientes/reset endpoint POST - Only master/coord can reset daily queue
    pacientes_reset_url = f"{BASE_URL}/pacientes/reset"

    # By master - should succeed (assumed 200 or 204)
    resp = requests.post(pacientes_reset_url, auth=master_auth, timeout=TIMEOUT)
    assert resp.status_code in (200,204), f"Master POST /pacientes/reset should succeed, got {resp.status_code}"

    # By coordenador - should succeed
    resp = requests.post(pacientes_reset_url, auth=coordenador_auth, timeout=TIMEOUT)
    assert resp.status_code in (200,204), f"Coordenador POST /pacientes/reset should succeed, got {resp.status_code}"

    # By recepcao - should fail 403
    resp = requests.post(pacientes_reset_url, auth=recepcao_auth, timeout=TIMEOUT)
    assert resp.status_code == 403, f"Recepcao POST /pacientes/reset should be forbidden, got {resp.status_code}"

test_pacientes_api_reset_daily_queue_rbac()
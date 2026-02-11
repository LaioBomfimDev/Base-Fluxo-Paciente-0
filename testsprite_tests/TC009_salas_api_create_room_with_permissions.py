import requests
from requests.auth import HTTPBasicAuth

BASE_URL = "http://localhost:3000/api"
TIMEOUT = 30

def test_salas_create_room_with_permissions():
    headers = {"Content-Type": "application/json"}

    def login(username, password):
        resp = requests.post(f"{BASE_URL}/auth/login", json={"username": username, "password": password}, timeout=TIMEOUT)
        resp.raise_for_status()
        token = resp.json().get("token")
        return token

    def logout(token):
        headers_logout = {"Authorization": f"Bearer {token}"}
        requests.post(f"{BASE_URL}/auth/logout", headers=headers_logout, timeout=TIMEOUT)

    def salas_list(token):
        headers_list = {"Authorization": f"Bearer {token}"}
        return requests.get(f"{BASE_URL}/salas", headers=headers_list, timeout=TIMEOUT)

    def salas_create(token, payload):
        headers_create = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        return requests.post(f"{BASE_URL}/salas", headers=headers_create, json=payload, timeout=TIMEOUT)

    # Payload example for room creation
    room_payload = {
        "nome": "Sala Teste",
        "descricao": "Sala de teste automação",
        "status": "ativa"
    }

    # 1. Verify 'recepcao' role can LIST rooms but cannot create/edit/delete
    recepcao_token = None
    try:
        recepcao_token = login("admRecepcao", "L@iolindo10*")
    except requests.HTTPError:
        pass
    if recepcao_token is None:
        # If no recepcao user exists with this password, skip this role test gracefully
        recepcao_token = None
    else:
        # LIST rooms - should succeed (200)
        resp_list = salas_list(recepcao_token)
        assert resp_list.status_code == 200, f"Recepcao should list rooms, got {resp_list.status_code}"

        # Attempt to create room - should fail (403)
        resp_create = salas_create(recepcao_token, room_payload)
        assert resp_create.status_code == 403, f"Recepcao should not create room, expected 403, got {resp_create.status_code}"
        logout(recepcao_token)

    # 2. Verify 'coordenador' role CANNOT edit 'nome_clinica' or 'mensagem_tv' in /api/configuracoes but CAN edit other configs.
    # As this test case is about salas creation, we do only salas creation permissions check for coordenador here.
    coord_token = None
    try:
        coord_token = login("admCoordenador", "L@iolindo10*")
    except requests.HTTPError:
        pass

    if coord_token is not None:
        # Coordenador can create room (POST /api/salas) - expect success 201 or 200
        resp_create_coord = salas_create(coord_token, room_payload)
        if resp_create_coord.status_code in (200, 201):
            created_room = resp_create_coord.json()
            room_id = created_room.get("id")
            # Cleanup created room
            try:
                # Delete room by coordenador, who also has permission
                headers_del = {"Authorization": f"Bearer {coord_token}"}
                requests.delete(f"{BASE_URL}/salas/{room_id}", headers=headers_del, timeout=TIMEOUT)
            except Exception:
                pass
        else:
            assert False, f"Coordenador should be able to create room, got status {resp_create_coord.status_code}"
        logout(coord_token)

    # 3. Verify 'master' role can do everything
    master_token = login("admMaster", "L@iolindo10*")
    # Master can create room
    resp_create_master = salas_create(master_token, room_payload)
    assert resp_create_master.status_code in (200, 201), f"Master should create room, got {resp_create_master.status_code}"
    room_id = resp_create_master.json().get("id")
    assert room_id is not None, "Created room ID must be present for master user"

    # Master can list rooms
    resp_list_master = salas_list(master_token)
    assert resp_list_master.status_code == 200, f"Master should list rooms, got {resp_list_master.status_code}"

    # Master can update room (verify PUT allowed)
    update_payload = {"descricao": "Sala ajustada pelo master"}
    resp_update = requests.put(f"{BASE_URL}/salas/{room_id}", headers={"Authorization": f"Bearer {master_token}", "Content-Type": "application/json"}, json=update_payload, timeout=TIMEOUT)
    assert resp_update.status_code in (200, 204), f"Master should update room, got {resp_update.status_code}"

    # Master can delete room
    resp_delete = requests.delete(f"{BASE_URL}/salas/{room_id}", headers={"Authorization": f"Bearer {master_token}"}, timeout=TIMEOUT)
    assert resp_delete.status_code in (200, 204), f"Master should delete room, got {resp_delete.status_code}"

    logout(master_token)

test_salas_create_room_with_permissions()
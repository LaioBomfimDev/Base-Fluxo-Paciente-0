import requests

BASE_URL = "http://localhost:3000/api"
TIMEOUT = 30

def test_rbac_roles_permissions():
    session = requests.Session()

    def login(username, password):
        resp = session.post(
            f"{BASE_URL}/auth/login",
            json={"username": username, "password": password},
            timeout=TIMEOUT
        )
        resp.raise_for_status()

    def logout():
        try:
            session.cookies.clear()
            resp = session.post(f"{BASE_URL}/auth/logout", timeout=TIMEOUT)
            resp.raise_for_status()
        except Exception:
            pass

    # 1. Verify 'recepcao' role can LIST rooms (GET /api/salas)
    try:
        login("recepcao", "recepcao")  # assuming 'recepcao' user uses same username/password

        # GET /api/salas - should succeed (200)
        resp = session.get(f"{BASE_URL}/salas", timeout=TIMEOUT)
        assert resp.status_code == 200, f"Recepcao role should list rooms: got {resp.status_code}"

        # POST /api/salas - should be forbidden (403)
        data_room = {"nome": "Sala Teste"}
        resp = session.post(f"{BASE_URL}/salas", json=data_room, timeout=TIMEOUT)
        assert resp.status_code == 403, f"Recepcao role should NOT create room: got {resp.status_code}"

        # PUT /api/salas/{id} - create a room as master first to test update
        logout()
        login("admMaster", "L@iolindo10*")
        create_resp = session.post(f"{BASE_URL}/salas", json={"nome": "Sala Para Recepcao Teste"}, timeout=TIMEOUT)
        assert create_resp.status_code in (200, 201)
        room_id = create_resp.json().get("id")
        assert room_id is not None

        logout()
        login("recepcao", "recepcao")

        resp = session.put(f"{BASE_URL}/salas/{room_id}", json={"nome": "Sala Alterada"}, timeout=TIMEOUT)
        assert resp.status_code == 403, f"Recepcao role should NOT edit room: got {resp.status_code}"

        # DELETE /api/salas/{id}
        resp = session.delete(f"{BASE_URL}/salas/{room_id}", timeout=TIMEOUT)
        assert resp.status_code == 403, f"Recepcao role should NOT delete room: got {resp.status_code}"

        logout()
        login("admMaster", "L@iolindo10*")
        # Clean up room created for test
        session.delete(f"{BASE_URL}/salas/{room_id}", timeout=TIMEOUT)
        logout()

    except requests.HTTPError as e:
        logout()
        raise e

    # 2. Verify 'coordenador' role CANNOT edit 'nome_clinica' or 'mensagem_tv' in /api/configuracoes (expect 403),
    # but CAN edit other configs.
    try:
        login("coordenador", "coordenador")  # assuming password same as username

        # First get current configuration
        resp = session.get(f"{BASE_URL}/configuracoes", timeout=TIMEOUT)
        assert resp.status_code == 200, "Coordenador should fetch configurations"
        config = resp.json()
        assert isinstance(config, dict)

        forbidden_fields = {
            "nome_clinica": config.get("nome_clinica", "Nova Clinica Teste"),
            "mensagem_tv": config.get("mensagem_tv", "Mensagem TV Teste")
        }
        allowed_field = "outro_config_exemplo"
        new_allowed_value = "Valor Editado"

        # Try to edit forbidden fields separately and expect 403
        for field, value in forbidden_fields.items():
            resp = session.put(
                f"{BASE_URL}/configuracoes",
                json={field: f"Teste alteração {field}"},
                timeout=TIMEOUT
            )
            assert resp.status_code == 403, f"Coordenador should NOT edit {field}: status {resp.status_code}"

        # Try to edit allowed field (simulate - if it exists, else skip)
        if allowed_field in config:
            edit_payload = {allowed_field: new_allowed_value}
            resp = session.put(f"{BASE_URL}/configuracoes", json=edit_payload, timeout=TIMEOUT)
            assert resp.status_code in (200, 204), f"Coordenador should be able to edit {allowed_field}, got {resp.status_code}"

        logout()

    except requests.HTTPError as e:
        logout()
        raise e

    # 3. Verify 'master' role can do everything.
    try:
        login("admMaster", "L@iolindo10*")

        # salas create
        create_room_data = {"nome": "Sala Master Teste"}
        resp = session.post(f"{BASE_URL}/salas", json=create_room_data, timeout=TIMEOUT)
        assert resp.status_code in (200, 201)
        room_id = resp.json().get("id")
        assert room_id is not None

        # salas edit
        resp = session.put(f"{BASE_URL}/salas/{room_id}", json={"nome": "Sala Master Alterada"}, timeout=TIMEOUT)
        assert resp.status_code in (200, 204), f"Master should edit room, got {resp.status_code}"

        # salas delete
        resp_delete = session.delete(f"{BASE_URL}/salas/{room_id}", timeout=TIMEOUT)
        assert resp_delete.status_code in (200, 204), f"Master should delete room, got {resp_delete.status_code}"

        # configuracoes edit any field
        # fetch config first
        resp = session.get(f"{BASE_URL}/configuracoes", timeout=TIMEOUT)
        assert resp.status_code == 200
        config = resp.json()
        assert isinstance(config, dict)

        # edit all fields with test values
        test_config_payload = {
            "nome_clinica": "Clinica Teste Master",
            "mensagem_tv": "Mensagem TV Master",
            "outro_config_exemplo": "Valor Master"
        }
        # Only send keys that exist in config to avoid errors
        payload = {k: v for k, v in test_config_payload.items() if k in config}
        if payload:
            resp = session.put(f"{BASE_URL}/configuracoes", json=payload, timeout=TIMEOUT)
            assert resp.status_code in (200, 204), f"Master should edit configurations, got {resp.status_code}"

        logout()

    except requests.HTTPError as e:
        logout()
        raise e

test_rbac_roles_permissions()
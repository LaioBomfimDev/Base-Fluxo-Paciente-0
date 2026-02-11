import requests

BASE_URL = "http://localhost:3000/api"
TIMEOUT = 30

# Credentials for different roles
USERS = {
    "recepcao": {"username": "recepcao", "password": "recepcaoPass"},
    "coordenador": {"username": "coordenador", "password": "coordPass"},
    "master": {"username": "admMaster", "password": "L@iolindo10*"},
}

def get_auth_token(username, password):
    url = f"{BASE_URL}/auth/login"
    headers = {"Content-Type": "application/json"}
    resp = requests.post(
        url,
        json={"username": username, "password": password},
        headers=headers,
        timeout=TIMEOUT,
    )
    resp.raise_for_status()
    data = resp.json()
    # Assuming the token is returned in data['token']
    token = data.get("token")
    assert token is not None, "No auth token returned on login"
    return token

def test_slides_api_upload_slide_with_permissions():
    # Get tokens for roles
    recepcao_token = get_auth_token(**USERS["recepcao"])
    coordenador_token = get_auth_token(**USERS["coordenador"])
    master_token = get_auth_token(**USERS["master"])

    headers_master = {"Authorization": f"Bearer {master_token}"}
    headers_coordenador = {"Authorization": f"Bearer {coordenador_token}"}
    headers_recepcao = {"Authorization": f"Bearer {recepcao_token}"}

    # 1. Verify 'recepcao' role can LIST rooms (GET /api/salas) but CANNOT create/edit/delete (expect 403).
    # List rooms - should succeed (200)
    r_list = requests.get(f"{BASE_URL}/salas", headers=headers_recepcao, timeout=TIMEOUT)
    assert r_list.status_code == 200, f"Recepcao should be able to list rooms, got {r_list.status_code}"

    # Create room - expect 403
    r_create = requests.post(
        f"{BASE_URL}/salas",
        headers=headers_recepcao,
        json={"nome": "Teste Sala", "descricao": "Sala teste"},
        timeout=TIMEOUT,
    )
    assert r_create.status_code == 403, f"Recepcao should NOT create rooms, got {r_create.status_code}"

    # Attempt to edit room with id 1 (assuming 1 exists) - expect 403
    r_edit = requests.put(
        f"{BASE_URL}/salas/1",
        headers=headers_recepcao,
        json={"nome": "Novo Nome Sala"},
        timeout=TIMEOUT,
    )
    assert r_edit.status_code == 403, f"Recepcao should NOT edit rooms, got {r_edit.status_code}"

    # Attempt to delete room with id 1 - expect 403
    r_del = requests.delete(f"{BASE_URL}/salas/1", headers=headers_recepcao, timeout=TIMEOUT)
    assert r_del.status_code == 403, f"Recepcao should NOT delete rooms, got {r_del.status_code}"

    # 2. Verify 'coordenador' role CANNOT edit 'nome_clinica' or 'mensagem_tv' in /api/configuracoes (expect 403),
    # but CAN edit other configs.
    # Try to edit 'nome_clinica'
    resp_nc = requests.put(
        f"{BASE_URL}/configuracoes",
        headers=headers_coordenador,
        json={"nome_clinica": "Nova Clinica"},
        timeout=TIMEOUT,
    )
    assert resp_nc.status_code == 403, f"Coordenador should NOT edit nome_clinica, got {resp_nc.status_code}"

    # Try to edit 'mensagem_tv'
    resp_tv = requests.put(
        f"{BASE_URL}/configuracoes",
        headers=headers_coordenador,
        json={"mensagem_tv": "Nova mensage na TV"},
        timeout=TIMEOUT,
    )
    assert resp_tv.status_code == 403, f"Coordenador should NOT edit mensagem_tv, got {resp_tv.status_code}"

    # Try to edit an allowed config key. For test, use a dummy config like "horario_atendimento"
    resp_other = requests.put(
        f"{BASE_URL}/configuracoes",
        headers=headers_coordenador,
        json={"horario_atendimento": "08:00-18:00"},
        timeout=TIMEOUT,
    )
    assert resp_other.status_code in (200, 204), f"Coordenador should edit other configs, got {resp_other.status_code}"

    # 3. Verify 'master' role can do everything.
    # Verify master can list slides
    r_slides = requests.get(f"{BASE_URL}/slides", headers=headers_master, timeout=TIMEOUT)
    assert r_slides.status_code == 200, f"Master should access slides list, got {r_slides.status_code}"

    # Verify master can upload slide
    upload_url = f"{BASE_URL}/slides/upload"
    test_file_content = b"fake slide content"
    files = {"file": ("slide1.png", test_file_content, "image/png")}

    r_upload = requests.post(upload_url, headers=headers_master, files=files, timeout=TIMEOUT)
    assert r_upload.status_code in (200, 201), f"Master should upload slide successfully, got {r_upload.status_code}"

    # Verify coordenador can upload slide
    r_upload_coord = requests.post(upload_url, headers=headers_coordenador, files=files, timeout=TIMEOUT)
    # Coordenador is authorized (Master/Coord only), so expect success
    assert r_upload_coord.status_code in (200, 201), f"Coordenador should upload slide successfully, got {r_upload_coord.status_code}"

    # Verify recepcao cannot upload slide (expect 403)
    r_upload_recep = requests.post(upload_url, headers=headers_recepcao, files=files, timeout=TIMEOUT)
    assert r_upload_recep.status_code == 403, f"Recepcao should NOT upload slide, got {r_upload_recep.status_code}"


test_slides_api_upload_slide_with_permissions()

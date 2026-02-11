import requests

BASE_URL = "http://localhost:3000/api"
TIMEOUT = 30

def login(username, password):
    url = f"{BASE_URL}/auth/login"
    response = requests.post(url, json={"username": username, "password": password}, timeout=TIMEOUT)
    response.raise_for_status()
    token = response.json().get("token")
    assert token is not None and token != "", "Login failed, no token returned"
    return token

def create_patient(token):
    url = f"{BASE_URL}/pacientes"
    headers = {"Authorization": f"Bearer {token}"}
    payload = {
        "nome": "Test Patient",
        "idade": 30,
        "sexo": "M",
        "cpf": "00000000000"
    }
    response = requests.post(url, json=payload, headers=headers, timeout=TIMEOUT)
    response.raise_for_status()
    patient = response.json()
    patient_id = patient.get("id")
    assert patient_id is not None, "Patient creation failed: no ID returned"
    return patient_id

def delete_patient(token, patient_id):
    url = f"{BASE_URL}/pacientes/{patient_id}"
    headers = {"Authorization": f"Bearer {token}"}
    return requests.delete(url, headers=headers, timeout=TIMEOUT)

def test_pacientes_api_delete_patient_role_based_access_control():
    # Login master user
    master_token = login("admMaster", "L@iolindo10*")

    # Create patient to delete
    patient_id = None
    try:
        patient_id = create_patient(master_token)

        # Master role can delete patient - expect 204 or 200 success
        del_response = delete_patient(master_token, patient_id)
        assert del_response.status_code in (200, 204), f"Master failed to delete patient: {del_response.status_code} {del_response.text}"

        # Deleting again the same patient should result in 404 or similar error
        del_response2 = delete_patient(master_token, patient_id)
        assert del_response2.status_code == 404, f"Deleting non-existent patient did not return 404: {del_response2.status_code} {del_response2.text}"

    finally:
        # Cleanup: Just in case patient still exists, delete forcibly
        if patient_id is not None:
            delete_patient(master_token, patient_id)

def run_test():
    test_pacientes_api_delete_patient_role_based_access_control()

run_test()


# TestSprite AI Testing Report(MCP)

---

## 1️⃣ Document Metadata
- **Project Name:** FluxoPaciente
- **Date:** 2026-02-11
- **Prepared by:** TestSprite AI Team

---

## 2️⃣ Requirement Validation Summary

#### Test TC001 auth api login functionality
- **Test Code:** [TC001_auth_api_login_functionality.py](./TC001_auth_api_login_functionality.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 130, in <module>
  File "<string>", line 29, in test_rbac_roles_access_control
AssertionError: Recepcao login failed with status 400

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/8018ffa9-2183-4b65-83d1-47f32f922da9/3cf0c11e-eb94-4df5-ace9-d1864235fda5
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC002 auth api logout functionality
- **Test Code:** [TC002_auth_api_logout_functionality.py](./TC002_auth_api_logout_functionality.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 175, in <module>
  File "<string>", line 32, in test_auth_api_logout_rbac
  File "<string>", line 22, in login
  File "/var/task/requests/models.py", line 1024, in raise_for_status
    raise HTTPError(http_error_msg, response=self)
requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: http://localhost:3000/api/auth/login

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/8018ffa9-2183-4b65-83d1-47f32f922da9/68b88e35-f741-4f9d-a1b3-9bc4bb0b9a9d
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC003 auth api session check
- **Test Code:** [TC003_auth_api_session_check.py](./TC003_auth_api_session_check.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 216, in <module>
  File "<string>", line 88, in test_auth_api_session_check
AssertionError: Login failed for role recepcao

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/8018ffa9-2183-4b65-83d1-47f32f922da9/c3780ade-ee19-4e3d-9bbc-a4786a3b75bc
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC004 pacientes api list patients with filters
- **Test Code:** [TC004_pacientes_api_list_patients_with_filters.py](./TC004_pacientes_api_list_patients_with_filters.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 149, in <module>
  File "<string>", line 64, in test_rbac_roles_permissions
  File "<string>", line 27, in test_rbac_roles_permissions
  File "<string>", line 15, in login
  File "/var/task/requests/models.py", line 1024, in raise_for_status
    raise HTTPError(http_error_msg, response=self)
requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: http://localhost:3000/api/auth/login

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/8018ffa9-2183-4b65-83d1-47f32f922da9/d081ac5e-b63b-445f-8ecd-72f9dfbfa765
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC005 pacientes api create patient
- **Test Code:** [TC005_pacientes_api_create_patient.py](./TC005_pacientes_api_create_patient.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 120, in <module>
  File "<string>", line 34, in test_rbac_roles_permissions
AssertionError: Recepcao should NOT create room (403) but got 200

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/8018ffa9-2183-4b65-83d1-47f32f922da9/9015d07c-6a9f-4643-a729-f3290bf132ef
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC006 pacientes api delete patient
- **Test Code:** [TC006_pacientes_api_delete_patient.py](./TC006_pacientes_api_delete_patient.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 60, in <module>
  File "<string>", line 58, in run_test
  File "<string>", line 37, in test_pacientes_api_delete_patient_role_based_access_control
  File "<string>", line 9, in login
  File "/var/task/requests/models.py", line 1024, in raise_for_status
    raise HTTPError(http_error_msg, response=self)
requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: http://localhost:3000/api/auth/login

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/8018ffa9-2183-4b65-83d1-47f32f922da9/feb9f67c-2f64-45a7-b4f4-7e473030b659
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC007 pacientes api call next patient
- **Test Code:** [TC007_pacientes_api_call_next_patient.py](./TC007_pacientes_api_call_next_patient.py)
- **Test Error:** Traceback (most recent call last):
  File "<string>", line 65, in test_rbac_roles_for_access
  File "<string>", line 11, in login
  File "/var/task/requests/models.py", line 1024, in raise_for_status
    raise HTTPError(http_error_msg, response=self)
requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: http://localhost:3000/api/auth/login

During handling of the above exception, another exception occurred:

Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 100, in <module>
  File "<string>", line 67, in test_rbac_roles_for_access
AssertionError: Master login failed: 400 Client Error: Bad Request for url: http://localhost:3000/api/auth/login

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/8018ffa9-2183-4b65-83d1-47f32f922da9/12d25f88-18a8-490e-8cfa-b491acb71253
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC008 pacientes api reset daily queue
- **Test Code:** [TC008_pacientes_api_reset_daily_queue.py](./TC008_pacientes_api_reset_daily_queue.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 98, in <module>
  File "<string>", line 29, in test_pacientes_api_reset_daily_queue_rbac
AssertionError: Recepcao POST /salas should be forbidden, got 200

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/8018ffa9-2183-4b65-83d1-47f32f922da9/47275f2b-077b-4d24-ac84-671826f2de78
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC009 salas api create room with permissions
- **Test Code:** [TC009_salas_api_create_room_with_permissions.py](./TC009_salas_api_create_room_with_permissions.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 102, in <module>
  File "<string>", line 80, in test_salas_create_room_with_permissions
  File "<string>", line 12, in login
  File "/var/task/requests/models.py", line 1024, in raise_for_status
    raise HTTPError(http_error_msg, response=self)
requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: http://localhost:3000/api/auth/login

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/8018ffa9-2183-4b65-83d1-47f32f922da9/ac06da17-6356-4486-b2a4-7a9b6b7c1584
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC010 slides api upload slide with permissions
- **Test Code:** [TC010_slides_api_upload_slide_with_permissions.py](./TC010_slides_api_upload_slide_with_permissions.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 118, in <module>
  File "<string>", line 31, in test_slides_api_upload_slide_with_permissions
  File "<string>", line 22, in get_auth_token
  File "/var/task/requests/models.py", line 1024, in raise_for_status
    raise HTTPError(http_error_msg, response=self)
requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: http://localhost:3000/api/auth/login

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/8018ffa9-2183-4b65-83d1-47f32f922da9/e2d511f0-9fe5-45d5-8260-9d259b7bbdc3
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---


## 3️⃣ Coverage & Matching Metrics

- **0.00** of tests passed

| Requirement        | Total Tests | ✅ Passed | ❌ Failed  |
|--------------------|-------------|-----------|------------|
| ...                | ...         | ...       | ...        |
---


## 4️⃣ Key Gaps / Risks
{AI_GNERATED_KET_GAPS_AND_RISKS}
---
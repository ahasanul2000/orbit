import json
import os
import sqlite3
import subprocess

# 1. Read or set postgres password for aaPanel
panel_pwd_file = "/www/server/panel/data/postgresAS.json"
db_password = "OrbitSecurePassword2026!"

if os.path.exists(panel_pwd_file):
    try:
        with open(panel_pwd_file, "r") as f:
            data = json.load(f)
            if "password" in data and data["password"]:
                db_password = data["password"]
    except Exception as e:
        print("Could not read postgresAS.json:", e)

# Save password in aaPanel postgresAS.json
with open(panel_pwd_file, "w") as f:
    json.dump({"password": db_password}, f)

print(f"Using aaPanel PostgreSQL Password: {db_password}")

# Set password in PostgreSQL
sql_set_pwd = f"ALTER USER postgres WITH PASSWORD '{db_password}';"
subprocess.run(["/www/server/pgsql/bin/psql", "-U", "postgres", "-c", sql_set_pwd], check=True)

# Register database 'orbit' in aaPanel default.db sqlite
con = sqlite3.connect('/www/server/panel/data/default.db')
cur = con.cursor()
cur.execute("SELECT id FROM databases WHERE name = ?", ("orbit",))
row = cur.fetchone()
if not row:
    cur.execute("""INSERT INTO databases (name, username, password, accept, ps, addtime, type, sid, db_type)
                   VALUES (?, ?, ?, ?, ?, datetime('now'), ?, ?, ?)""",
                ("orbit", "postgres", db_password, "127.0.0.1", "Orbit Chatbot Database", "pgsql", 0, 0))
    con.commit()
    print("Database 'orbit' registered in aaPanel!")
else:
    cur.execute("UPDATE databases SET password = ? WHERE name = ?", (db_password, "orbit"))
    con.commit()
    print("Database 'orbit' record updated in aaPanel!")
con.close()

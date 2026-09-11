import subprocess

conf_file = "/www/server/pgsql/data/postgresql.conf"
with open(conf_file, "r") as f:
    conf = f.read()

if "listen_addresses = '*'" not in conf:
    conf = conf.replace("#listen_addresses = 'localhost'", "listen_addresses = '*'")
    conf = conf.replace("listen_addresses = 'localhost'", "listen_addresses = '*'")
    with open(conf_file, "w") as f:
        f.write(conf)
    print("[*] Updated listen_addresses to '*'")

hba_file = "/www/server/pgsql/data/pg_hba.conf"
with open(hba_file, "r") as f:
    hba = f.read()

lines_to_add = [
    "host    all             all             172.16.0.0/12           trust\n",
    "host    all             all             10.0.0.0/8             trust\n",
    "host    all             all             all                     scram-sha-256\n"
]

modified = False
for line in lines_to_add:
    if line.strip() not in hba:
        hba += line
        modified = True

if modified:
    with open(hba_file, "w") as f:
        f.write(hba)
    print("[*] Added network trust rules to pg_hba.conf")

# Restart pgsql
subprocess.run(["/etc/init.d/pgsql", "restart"], check=True)
print("[SUCCESS] aaPanel PostgreSQL restarted with network access enabled!")

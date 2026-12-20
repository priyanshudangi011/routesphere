"""Round-trip an encrypted archive in a fresh database inside RouteSphere's container."""
import hashlib
import json
import subprocess
import tempfile
import uuid
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from secrets import token_bytes

container = "routesphere-postgres-1"


def docker(*args, data=None):
    return subprocess.run(["docker", "exec", "-i", container, *args],
                          input=data, capture_output=True, check=True).stdout


project = subprocess.check_output(["docker", "inspect", "--format",
                                   '{{index .Config.Labels "com.docker.compose.project"}}', container],
                                  text=True).strip()
if project != "routesphere":
    raise SystemExit("Restore drill needs the dedicated RouteSphere Compose container.")

target = "routesphere_restore_" + uuid.uuid4().hex[:12]
archive = docker("pg_dump", "-Fc", "-U", "routesphere", "routesphere")
nonce = token_bytes(12)
cipher = AESGCM(AESGCM.generate_key(bit_length=256))
aad = b"routesphere-restore-drill-v1"
with tempfile.TemporaryDirectory(prefix="routesphere-restore-") as temp:
    encrypted = Path(temp) / "backup.aesgcm"
    encrypted.write_bytes(nonce + cipher.encrypt(nonce, archive, aad))
    blob = encrypted.read_bytes()
    plaintext = cipher.decrypt(blob[:12], blob[12:], aad)
    docker("createdb", "-U", "routesphere", target)
    try:
        docker("pg_restore", "--exit-on-error", "-U", "routesphere", "-d", target, data=plaintext)
        query = '''SELECT json_build_object(
          'shipments', (SELECT count(*) FROM "Shipment"),
          'vehicles', (SELECT count(*) FROM "Vehicle"),
          'gpsEvents', (SELECT count(*) FROM "GpsEvent"),
          'positionDigest', (SELECT md5(string_agg("vehicleId" || "eventId", ',' ORDER BY "vehicleId")) FROM "Position"),
          'vector', (SELECT count(*) FROM pg_extension WHERE extname='vector'));'''
        source = json.loads(docker("psql", "-At", "-U", "routesphere", "-d", "routesphere", "-c", query))
        restored = json.loads(docker("psql", "-At", "-U", "routesphere", "-d", target, "-c", query))
        if source != restored or restored["vector"] != 1:
            raise AssertionError("Restored data failed to match the source.")
        print(json.dumps({"result":"restored", "ciphertextSha256":hashlib.sha256(blob).hexdigest(),
                          "records":restored}, sort_keys=True))
    finally:
        docker("dropdb", "-U", "routesphere", target)

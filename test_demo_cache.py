import http.client
import os
import tempfile
import threading
import unittest
from functools import partial
from pathlib import Path

from local_server import LocalHandler, LocalServer


class DemoCacheTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.server = LocalServer(("127.0.0.1", 0), partial(LocalHandler, directory=temp.name))
        thread = threading.Thread(target=self.server.serve_forever)
        thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(thread.join)
        self.addCleanup(self.server.shutdown)

    def request(self, path, headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=5)
        try:
            connection.request("GET", path, headers=headers or {})
            response = connection.getresponse()
            return response.status, dict(response.getheaders()), response.read()
        finally:
            connection.close()

    def test_replaced_demo_photo_is_served_even_with_the_original_mtime(self):
        (self.root / "samples").mkdir()
        demo = self.root / "samples" / "reference.jpeg"
        demo.write_bytes(b"old demo")
        status, headers, body = self.request("/samples/reference.jpeg")
        self.assertEqual((status, body), (200, b"old demo"))
        original_time = demo.stat()
        demo.write_bytes(b"new demo")
        os.utime(demo, ns=(original_time.st_atime_ns, original_time.st_mtime_ns))
        status, headers, body = self.request("/samples/reference.jpeg", headers={
            "If-Modified-Since": headers["Last-Modified"],
        })
        self.assertEqual((status, body), (200, b"new demo"))
        self.assertEqual(headers["Cache-Control"], "no-store")


if __name__ == "__main__":
    unittest.main()

"""Exercise the same JSON and static entry points as the web client."""
import json
import threading
import unittest
from http.server import ThreadingHTTPServer
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import urlopen

from server import Handler


class HTTPChecks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.http = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.thread = threading.Thread(target=cls.http.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f"http://127.0.0.1:{cls.http.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.http.shutdown()
        cls.http.server_close()
        cls.thread.join()

    def test_catalog_to_snapshot(self):
        with urlopen(self.base + "/catalog.json") as response:
            self.assertEqual(response.headers.get_content_type(), "application/json")
            tokens = json.load(response)
        with patch.dict("os.environ", {"COINGECKO_API_KEY": ""}):
            with urlopen(self.base + "/api/market?mint=" + tokens[1]["mint"]) as response:
                market = json.load(response)
        self.assertEqual(market["symbol"], tokens[1]["symbol"])
        self.assertEqual(market["mode"], "snapshot")

    def test_invalid_mint(self):
        with self.assertRaises(HTTPError) as error:
            urlopen(self.base + "/api/market?mint=invalid")
        self.assertEqual(error.exception.code, 400)

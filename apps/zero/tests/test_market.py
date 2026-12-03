import unittest
from unittest.mock import patch
from market import CATALOG, valid_mint, fetch_quote
from server import market_for


class MarketChecks(unittest.TestCase):
    def test_mints(self):
        self.assertTrue(all(valid_mint(t["mint"]) for t in CATALOG))
        self.assertFalse(valid_mint("z"*44))
        self.assertFalse(valid_mint("../abc"))
        self.assertFalse(valid_mint("0"*44))

    def test_recording_is_labeled_and_real(self):
        with patch.dict("os.environ", {"COINGECKO_API_KEY": ""}):
            m = market_for(CATALOG[0]["mint"])
        self.assertEqual(m["mode"], "snapshot")
        self.assertGreater(len(m["closes"]), 30)
        self.assertTrue(all(t % 86400 == 0 and v > 0 for t, v in m["closes"]))

    def test_unquoted_amount_is_rejected(self):
        with self.assertRaises(ValueError):
            fetch_quote(CATALOG[0]["mint"], str(2**64))

    def test_mismatched_route_is_rejected(self):
        with patch("market.read_json", return_value={"inAmount": "21"}):
            with self.assertRaisesRegex(ValueError, "match"):
                fetch_quote(CATALOG[0]["mint"], "20")

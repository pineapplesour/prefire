import unittest

from pipeline.catalog import CLEARS, category


class CatalogTests(unittest.TestCase):
    def test_categories(self):
        self.assertEqual(category("cyber-cage"), "smoke")
        self.assertEqual(category("trapwire"), "placeable")

    def test_player_reveals_do_not_clear_utility(self):
        for ability in ("haunt", "recon-bolt"):
            with self.subTest(ability=ability):
                self.assertNotIn(ability, CLEARS)


if __name__ == "__main__":
    unittest.main()
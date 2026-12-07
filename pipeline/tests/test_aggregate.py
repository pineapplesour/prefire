import unittest

from pipeline.aggregate import AGGRESSIVE_SHARE, GRID, MapInfo, circuit, display_name, forward_cells, tb


class TimeBucketTests(unittest.TestCase):
    def test_bucket_edges(self):
        cases = [
            (-10, 0), (-0.001, 0), (0, 1), (9.999, 1), (10, 2),
            (19.999, 2), (20, 3), (29.999, 3), (30, 4), (39.999, 4),
            (40, 5), (59.999, 5), (60, 6), (120, 6),
        ]
        for seconds, expected in cases:
            with self.subTest(seconds=seconds):
                self.assertEqual(tb(seconds), expected)


class CircuitTests(unittest.TestCase):
    def test_event_names(self):
        cases = [
            ("VCT Americas - Stage 1", "VCT Americas"),
            ("Game Changers Americas - Series 1", "GC Americas"),
            ("VALORANT Masters Bangkok - Playoffs", "Masters"),
        ]
        for event, expected in cases:
            with self.subTest(event=event):
                self.assertEqual(circuit(event), expected)


class MapInfoTests(unittest.TestCase):
    def setUp(self):
        self.map = MapInfo({
            "displayName": "Test Map",
            "xMultiplier": 0.01,
            "yMultiplier": -0.02,
            "xScalarToAdd": 0.1,
            "yScalarToAdd": 0.9,
            "callouts": [{
                "superRegionName": "Mid", "regionName": "Courtyard",
                "location": {"x": 20, "y": 30},
            }],
        })

    def test_inside_image(self):
        u, v = self.map.uv(20, 30)
        self.assertAlmostEqual(u, 0.4)
        self.assertAlmostEqual(v, 0.5)
        self.assertEqual(self.map.cell(20, 30), 24 * GRID + 19)

    def test_outside_image(self):
        for x, y in [(20, -11), (20, 90), (-6, 30), (46, 30)]:
            with self.subTest(x=x, y=y):
                self.assertIsNone(self.map.cell(x, y))


class DisplayNameTests(unittest.TestCase):
    def test_team_names(self):
        cases = [
            ("MIBR (1)", ["VCT Americas - Stage 1"], "MIBR"),
            ("GIANTX (2)", ["Game Changers EMEA - Series 1"], "GIANTX GC"),
            ("GIANTX", ["Game Changers EMEA - Series 1"], "GIANTX"),
            ("GIANTX GC (2)", ["Game Changers EMEA - Series 1"], "GIANTX GC"),
        ]
        for raw, events, expected in cases:
            with self.subTest(raw=raw):
                self.assertEqual(display_name(raw, events), expected)


class ForwardCellsTests(unittest.TestCase):
    def test_share_threshold_and_callouts(self):
        shares = [0.8, AGGRESSIVE_SHARE - 0.01, None, 0.8, 0.8, AGGRESSIVE_SHARE, 0.8, 0.8]
        cell_callout = [0, 0, 0, 1, 2, 0, None, 3]
        callouts = [
            {"super": "Mid", "name": "Mid Courtyard"},
            {"super": "Defender Side", "name": "Defender Spawn"},
            {"super": "A", "name": "A Site"},
            {"super": "A", "name": "A Site Entrance"},
        ]
        self.assertEqual(forward_cells(shares, cell_callout, callouts), {0, 5, 6, 7})


if __name__ == "__main__":
    unittest.main()
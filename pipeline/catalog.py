"""Static knowledge used by the aggregator: utility categories and which abilities can clear or reveal utility.

Categories follow the hackathon brief's priority: placeable utility first, then recon, smokes, reactive stall, flashes.
"""

PLACEABLE = {
    "trapwire", "cyber-cage", "spycam", "alarmbot", "turret", "nanoswarm", "lockdown", "sonic-sensor", "gravnet",
    "barrier-mesh", "razorvine", "shear", "arc-rose", "steel-garden", "trademark", "rendezvous", "barrier-orb",
    "slow-orb", "interceptor", "crosscut", "chokehold",
}
RECON = {
    "recon-bolt", "owl-drone", "haunt", "prowler", "trailblazer", "seekers", "zero-point", "wingman", "stealth-drone",
    "special-delivery", "fakeout", "nightfall", "hunter-s-fury",
}
SMOKE = {
    "dark-cover", "sky-smoke", "nebula", "cloudburst", "toxic-screen", "poison-cloud", "ruse", "cove", "high-tide",
    "waveform", "harmonize", "viper-s-pit", "from-the-shadows",
}
STALL = {
    "snake-bite", "incendiary", "mosh-pit", "fault-line", "aftershock", "blaze", "hot-hands", "paint-shells",
    "frag-ment", "gravity-well", "nova-pulse", "rolling-thunder", "storm-surge", "seize", "m-pulse", "guided-salvo",
    "orbital-strike", "annihilation", "bassquake", "thrash", "undercut", "saturate", "displacement", "flow",
}
FLASH = {
    "curveball", "flashpoint", "paranoia", "blindside", "guiding-light", "leer", "flash-drive", "dizzy", "flashbulb",
    "refract",
}

CATEGORY_ORDER = ["placeable", "recon", "smoke", "stall", "flash", "other"]


def category(ability: str) -> str:
    a = ability or ""
    if a in PLACEABLE:
        return "placeable"
    if a in RECON:
        return "recon"
    if a in SMOKE:
        return "smoke"
    if a in STALL:
        return "stall"
    if a in FLASH:
        return "flash"
    return "other"


# Abilities that let an attacker find or destroy placed utility before walking into it.
# Written by us from ability descriptions; shown in the app as "can clear or reveal".
CLEARS = {
    "recon-bolt": "reveals", "owl-drone": "scouts and tags", "shock-bolt": "destroys", "haunt": "reveals",
    "prowler": "scouts", "trailblazer": "scouts", "seekers": "hunts", "zero-point": "suppresses",
    "frag-ment": "destroys", "wingman": "scouts", "stealth-drone": "scouts", "special-delivery": "destroys",
    "guided-salvo": "destroys", "boom-bot": "scouts", "paint-shells": "destroys", "blast-pack": "destroys",
    "aftershock": "destroys", "fault-line": "pushes through", "fakeout": "baits", "dizzy": "scouts",
    "snake-bite": "destroys", "incendiary": "destroys", "nanoswarm": "destroys", "mosh-pit": "destroys",
    "hot-hands": "destroys", "orbital-strike": "destroys", "null-cmd": "suppresses",
}

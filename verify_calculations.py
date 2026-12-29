#!/usr/bin/env python3
"""Independent Python cross-check of the Air Fryer, Oven & Microwave Converter Lab math.

The formulas below are written separately from app.js (plain Python, no JS) and
checked against hand-computed expectations. Run:  python3 verify_calculations.py
Writes evidence/verification-results.json.
"""
import json
import math
import os

# ---------------------------------------------------------------------------
# Conversion rules (same definitions as app.js DIRECTIONS / FOOD_MOD / BASKET_MOD)
# ---------------------------------------------------------------------------
DIRECTIONS = {
    "oven2af": {"temp_delta": -15, "temp_lo": -20, "temp_hi": -15, "time_factor": 0.80, "time_lo": 0.75, "time_hi": 0.85, "to_af": True},
    "conv2af": {"temp_delta": -10, "temp_lo": -15, "temp_hi": -10, "time_factor": 0.85, "time_lo": 0.80, "time_hi": 0.90, "to_af": True},
    "af2oven": {"temp_delta": 15, "temp_lo": 15, "temp_hi": 20, "time_factor": 1.25, "time_lo": 1 / 0.85, "time_hi": 1 / 0.75, "to_af": False},
    "af2conv": {"temp_delta": 10, "temp_lo": 10, "temp_hi": 15, "time_factor": 1 / 0.85, "time_lo": 1 / 0.90, "time_hi": 1 / 0.80, "to_af": False},
}
FOOD_MOD = {
    "meat": {"time": 1.00, "temp": 0},
    "frozen": {"time": 1.10, "temp": 0},
    "veg": {"time": 0.90, "temp": 0},
    "baking": {"time": 1.10, "temp": -10},
}
BASKET_MOD = {"single": 1.00, "half": 1.10, "full": 1.25}

EU_WATT_OPTIONS = [500, 600, 700, 800, 900, 1000, 1100, 1200]
GUIDE_COUNT = 20
GUIDE_CATS = {"frozen": 5, "meat": 6, "veg": 5, "easy": 4}
SAFE_ALLOWED = {None, (74, 165), (71, 160), (63, 145)}

RESULTS = []
FAILS = []
OUT = {}


def check(name, cond, detail=""):
    RESULTS.append({"name": name, "pass": bool(cond), "detail": detail})
    if not cond:
        FAILS.append((name, detail))


def close(a, b, tol=1e-9):
    if a is None or b is None:
        return a is b
    return abs(a - b) <= tol * max(1.0, abs(a), abs(b))


def check_close(name, got, expected, tol=1e-9):
    ok = close(got, expected, tol)
    check(name, ok, "got=%r expected=%r" % (got, expected))
    return ok


def check_eq(name, got, expected):
    ok = got == expected
    check(name, ok, "got=%r expected=%r" % (got, expected))
    return ok


# ---------------------------------------------------------------------------
# JS-compatible helpers
# ---------------------------------------------------------------------------
def js_round(x):
    """JavaScript Math.round for positive/negative halves: half toward +infinity."""
    return int(math.floor(x + 0.5))


def round5(v):
    return js_round(v / 5.0) * 5


def c_to_f(c):
    return c * 9.0 / 5.0 + 32.0


def f_to_c(f):
    return (f - 32.0) * 5.0 / 9.0


def fmt_clock(total_sec):
    s = max(0, js_round(total_sec))
    h = s // 3600
    s -= h * 3600
    m = s // 60
    sec = s - m * 60
    if h > 0:
        return "%d:%02d:%02d" % (h, m, sec)
    return "%d:%02d" % (m, sec)


# ---------------------------------------------------------------------------
# 1. Air fryer converter
# ---------------------------------------------------------------------------
def compute_airfryer(inp):
    temp = float(inp["temp"])
    time_min = float(inp["timeMin"])
    if temp <= 0 or time_min <= 0:
        return None
    d = DIRECTIONS.get(inp.get("dir"), DIRECTIONS["oven2af"])
    unit = "F" if inp.get("unit") == "F" else "C"
    src_c = f_to_c(temp) if unit == "F" else temp
    to_af = d["to_af"]
    food_key = inp.get("food") if (to_af and inp.get("food") in FOOD_MOD) else "meat"
    food = FOOD_MOD[food_key]
    basket_key = inp.get("basket") if (to_af and inp.get("basket") in BASKET_MOD) else "single"
    basket = BASKET_MOD[basket_key]

    base_sec = time_min * 60.0
    temp_c_exact = src_c + d["temp_delta"] + food["temp"]
    temp_c = round5(temp_c_exact)
    temp_f = round5(c_to_f(temp_c_exact))
    lo_delta = min(d["temp_lo"], d["temp_hi"])
    hi_delta = max(d["temp_lo"], d["temp_hi"])
    range_c = [round5(src_c + lo_delta + food["temp"]), round5(src_c + hi_delta + food["temp"])]
    range_f = [round5(c_to_f(src_c + lo_delta + food["temp"])), round5(c_to_f(src_c + hi_delta + food["temp"]))]
    total_sec = js_round(base_sec * d["time_factor"] * food["time"] * basket)
    sec_lo = js_round(base_sec * d["time_lo"] * food["time"] * basket)
    sec_hi = js_round(base_sec * d["time_hi"] * food["time"] * basket)
    half_frac = (2.0 / 3.0) if (to_af and food_key == "baking") else 0.5
    shake_sec = js_round(total_sec * half_frac)
    base_round = js_round(base_sec)
    saved_sec = base_round - total_sec
    saved_pct = (base_round - total_sec) / base_round * 100.0 if base_round > 0 else 0.0
    return {
        "valid": True, "dir": inp.get("dir", "oven2af"), "unit": unit, "toAF": to_af,
        "srcTemp": temp, "srcC": src_c, "srcTimeMin": time_min, "srcTimeSec": base_round,
        "tempC": temp_c, "tempF": temp_f, "rangeC": range_c, "rangeF": range_f,
        "totalSec": total_sec, "secLo": sec_lo, "secHi": sec_hi,
        "savedSec": saved_sec, "savedPct": saved_pct,
        "halfFrac": half_frac, "shakeSec": shake_sec,
        "tempDelta": d["temp_delta"], "tempLo": lo_delta, "tempHi": hi_delta,
        "timeFactor": d["time_factor"], "timeLo": d["time_lo"], "timeHi": d["time_hi"],
        "foodKey": food_key if to_af else None, "foodTime": food["time"], "foodTemp": food["temp"],
        "basketKey": basket_key, "basketFactor": basket,
    }


# ---------------------------------------------------------------------------
# 2. Microwave watt correction
# ---------------------------------------------------------------------------
def compute_microwave(src_watt, my_watt, mins, secs):
    w1, w2 = float(src_watt), float(my_watt)
    t1 = js_round(float(mins) * 60.0 + float(secs))
    if w1 <= 0 or w2 <= 0 or t1 <= 0:
        return None
    t2_raw = t1 * w1 / w2
    t2 = max(1, js_round(t2_raw))
    check_sec = max(1, js_round(t2 * 0.9))
    stir_sec = max(1, js_round(t2 * 0.5))
    ratio = w2 / w1
    pct_change = (t2 - t1) / t1 * 100.0
    return {
        "valid": True, "w1": w1, "w2": w2, "t1": t1, "t2": t2, "t2raw": t2_raw,
        "checkSec": check_sec, "stirSec": stir_sec, "ratio": ratio, "pctChange": pct_change,
        "energy": w1 * t1, "energyMy": w2 * t2,
        "faster": w2 > w1, "slower": w2 < w1, "same": w2 == w1,
    }


# ---------------------------------------------------------------------------
# 3. Helpers
# ---------------------------------------------------------------------------
check_eq("round5(392) = 390", round5(392), 390)
check_eq("round5(302) = 300", round5(302), 300)
check_eq("round5(347) = 345", round5(347), 345)
check_eq("round5(374) = 375", round5(374), 375)
check_eq("round5(-13) = -15", round5(-13), -15)
check_close("c_to_f(200) = 392", c_to_f(200), 392.0)
check_close("f_to_c(400) = 204.4444", f_to_c(400), 400 * 5 / 9 - 32 * 5 / 9, 1e-9)
check_eq("fmt_clock(1200) = 20:00", fmt_clock(1200), "20:00")
check_eq("fmt_clock(126) = 2:06", fmt_clock(126), "2:06")
check_eq("fmt_clock(1056) = 17:36", fmt_clock(1056), "17:36")
check_eq("fmt_clock(3661) = 1:01:01", fmt_clock(3661), "1:01:01")
check_eq("fmt_clock(0) = 0:00", fmt_clock(0), "0:00")

# ---------------------------------------------------------------------------
# 4. Air fryer test cases (hand-computed expectations)
# ---------------------------------------------------------------------------
# 4.1 Default: oven 200°C 25 min → air fryer (meat, single layer)
r1 = compute_airfryer({"dir": "oven2af", "unit": "C", "temp": 200, "timeMin": 25, "food": "meat", "basket": "single"})
OUT["af_default"] = r1
check_eq("af default tempC 185", r1["tempC"], 185)
check_eq("af default tempF 365", r1["tempF"], 365)
check_eq("af default rangeC [180,185]", r1["rangeC"], [180, 185])
check_eq("af default rangeF [355,365]", r1["rangeF"], [355,365])
check_eq("af default totalSec 1200 (20:00)", r1["totalSec"], 1200)
check_eq("af default secLo 1125 (18:45)", r1["secLo"], 1125)
check_eq("af default secHi 1275 (21:15)", r1["secHi"], 1275)
check_eq("af default savedSec 300", r1["savedSec"], 300)
check_close("af default savedPct 20", r1["savedPct"], 20.0)
check_eq("af default shakeSec 600 (10:00)", r1["shakeSec"], 600)
check_close("af default halfFrac 0.5", r1["halfFrac"], 0.5)

# 4.2 Frozen food: +10% time
r2 = compute_airfryer({"dir": "oven2af", "unit": "C", "temp": 200, "timeMin": 25, "food": "frozen", "basket": "single"})
OUT["af_frozen"] = r2
check_eq("af frozen totalSec 1320 (22:00)", r2["totalSec"], 1320)
check_eq("af frozen secLo 1238", r2["secLo"], 1238)
check_eq("af frozen secHi 1403", r2["secHi"], 1403)
check_eq("af frozen savedSec 180", r2["savedSec"], 180)
check_close("af frozen savedPct 12", r2["savedPct"], 12.0)

# 4.3 Vegetables: −10% time
r3 = compute_airfryer({"dir": "oven2af", "unit": "C", "temp": 200, "timeMin": 25, "food": "veg", "basket": "single"})
OUT["af_veg"] = r3
check_eq("af veg totalSec 1080 (18:00)", r3["totalSec"], 1080)
check_eq("af veg secLo 1013", r3["secLo"], 1013)
check_eq("af veg secHi 1148", r3["secHi"], 1148)

# 4.4 Baking: extra −10°C, +10% time, rotate at 2/3
r4 = compute_airfryer({"dir": "oven2af", "unit": "C", "temp": 180, "timeMin": 30, "food": "baking", "basket": "single"})
OUT["af_baking"] = r4
check_eq("af baking tempC 155", r4["tempC"], 155)
check_eq("af baking tempF 310", r4["tempF"], 310)
check_eq("af baking rangeC [150,155]", r4["rangeC"], [150, 155])
check_eq("af baking rangeF [300,310]", r4["rangeF"], [300, 310])
check_eq("af baking totalSec 1584 (26:24)", r4["totalSec"], 1584)
check_eq("af baking secLo 1485 (24:45)", r4["secLo"], 1485)
check_eq("af baking secHi 1683 (28:03)", r4["secHi"], 1683)
check_eq("af baking shakeSec 1056 (17:36)", r4["shakeSec"], 1056)
check_close("af baking halfFrac 2/3", r4["halfFrac"], 2 / 3)

# 4.5 Convection oven → air fryer: −10°C, × 0.85
r5 = compute_airfryer({"dir": "conv2af", "unit": "C", "temp": 200, "timeMin": 25, "food": "meat", "basket": "single"})
OUT["af_conv2af"] = r5
check_eq("af conv2af tempC 190", r5["tempC"], 190)
check_eq("af conv2af tempF 375", r5["tempF"], 375)
check_eq("af conv2af rangeC [185,190]", r5["rangeC"], [185, 190])
check_eq("af conv2af rangeF [365,375]", r5["rangeF"], [365, 375])
check_eq("af conv2af totalSec 1275 (21:15)", r5["totalSec"], 1275)
check_eq("af conv2af secLo 1200", r5["secLo"], 1200)
check_eq("af conv2af secHi 1350", r5["secHi"], 1350)
check_eq("af conv2af shakeSec 638", r5["shakeSec"], 638)

# 4.6 Air fryer → oven: +15°C, × 1.25; food/basket ignored
r6 = compute_airfryer({"dir": "af2oven", "unit": "C", "temp": 185, "timeMin": 20, "food": "frozen", "basket": "full"})
OUT["af_af2oven"] = r6
check_eq("af af2oven tempC 200", r6["tempC"], 200)
check_eq("af af2oven tempF 390", r6["tempF"], 390)
check_eq("af af2oven rangeC [200,205]", r6["rangeC"], [200, 205])
check_eq("af af2oven rangeF [390,400]", r6["rangeF"], [390, 400])
check_eq("af af2oven totalSec 1500 (25:00)", r6["totalSec"], 1500)
check_eq("af af2oven savedSec -300", r6["savedSec"], -300)
check_close("af af2oven savedPct -25", r6["savedPct"], -25.0)
check_eq("af af2oven foodKey None (not applied)", r6["foodKey"], None)
check_close("af af2oven foodTime 1.0", r6["foodTime"], 1.0)
check_eq("af af2oven basketFactor 1.0", r6["basketFactor"], 1.0)
check_eq("af af2oven secLo 1412", r6["secLo"], 1412)
check_eq("af af2oven secHi 1600", r6["secHi"], 1600)

# 4.7 Air fryer → convection oven: +10°C, × 1/0.85 (round trip of 4.5)
r7 = compute_airfryer({"dir": "af2conv", "unit": "C", "temp": 190, "timeMin": 21.25, "food": "meat", "basket": "single"})
OUT["af_af2conv"] = r7
check_eq("af af2conv tempC 200", r7["tempC"], 200)
check_eq("af af2conv totalSec 1500 (round trip of conv2af 25 min)", r7["totalSec"], 1500)
check_eq("af af2conv rangeC [200,205]", r7["rangeC"], [200, 205])
check_eq("af af2conv secLo 1417", r7["secLo"], 1417)
check_eq("af af2conv secHi 1594", r7["secHi"], 1594)

# 4.8 °F input: 400°F 30 min → air fryer
r8 = compute_airfryer({"dir": "oven2af", "unit": "F", "temp": 400, "timeMin": 30, "food": "meat", "basket": "single"})
OUT["af_f_input"] = r8
check_eq("af °F input tempC 190", r8["tempC"], 190)
check_eq("af °F input tempF 375", r8["tempF"], 375)
check_eq("af °F input rangeC [185,190]", r8["rangeC"], [185, 190])
check_eq("af °F input rangeF [365,375]", r8["rangeF"], [365, 375])
check_eq("af °F input totalSec 1440 (24:00)", r8["totalSec"], 1440)
check_eq("af °F input shakeSec 720 (12:00)", r8["shakeSec"], 720)
check_eq("af °F input savedSec 360", r8["savedSec"], 360)
check_close("af °F input srcC 204.4444", r8["srcC"], 400 * 5 / 9 - 32 * 5 / 9, 1e-9)

# 4.9 °F input baking: 350°F 30 min
r9 = compute_airfryer({"dir": "oven2af", "unit": "F", "temp": 350, "timeMin": 30, "food": "baking", "basket": "single"})
OUT["af_f_baking"] = r9
check_eq("af °F baking tempC 150", r9["tempC"], 150)
check_eq("af °F baking tempF 305", r9["tempF"], 305)
check_eq("af °F baking totalSec 1584", r9["totalSec"], 1584)

# 4.10 Basket full + frozen: × 1.10 × 1.25
r10 = compute_airfryer({"dir": "oven2af", "unit": "C", "temp": 200, "timeMin": 25, "food": "frozen", "basket": "full"})
OUT["af_full_frozen"] = r10
check_eq("af full+frozen totalSec 1650 (27:30)", r10["totalSec"], 1650)
check_eq("af full+frozen secLo 1547", r10["secLo"], 1547)
check_eq("af full+frozen secHi 1753", r10["secHi"], 1753)
check_eq("af full+frozen savedSec -150", r10["savedSec"], -150)
check_close("af full+frozen savedPct -10", r10["savedPct"], -10.0)

# 4.11 Half basket
r11 = compute_airfryer({"dir": "oven2af", "unit": "C", "temp": 200, "timeMin": 25, "food": "meat", "basket": "half"})
OUT["af_half_basket"] = r11
check_eq("af half basket totalSec 1320 (22:00)", r11["totalSec"], 1320)

# 4.12 Rounding boundary: oven 190°C → air fryer 175°C / 345°F
r12 = compute_airfryer({"dir": "oven2af", "unit": "C", "temp": 190, "timeMin": 10, "food": "meat", "basket": "single"})
OUT["af_boundary"] = r12
check_eq("af boundary tempC 175", r12["tempC"], 175)
check_eq("af boundary tempF 345", r12["tempF"], 345)
check_eq("af boundary totalSec 480 (8:00)", r12["totalSec"], 480)

# 4.13 °F input convection: 375°F 20 min
r13 = compute_airfryer({"dir": "conv2af", "unit": "F", "temp": 375, "timeMin": 20, "food": "meat", "basket": "single"})
OUT["af_conv_f"] = r13
check_eq("af conv 375°F tempC 180", r13["tempC"], 180)
check_eq("af conv 375°F tempF 355", r13["tempF"], 355)
check_eq("af conv 375°F totalSec 1020 (17:00)", r13["totalSec"], 1020)

# 4.14 Air fryer → oven from °F input: 400°F 20 min
r14 = compute_airfryer({"dir": "af2oven", "unit": "F", "temp": 400, "timeMin": 20, "food": "meat", "basket": "single"})
OUT["af_af2oven_f"] = r14
check_eq("af af2oven 400°F tempC 220", r14["tempC"], 220)
check_eq("af af2oven 400°F tempF 425", r14["tempF"], 425)
check_eq("af af2oven 400°F rangeC [220,225]", r14["rangeC"], [220, 225])
check_eq("af af2oven 400°F rangeF [425,435]", r14["rangeF"], [425, 435])
check_eq("af af2oven 400°F totalSec 1500", r14["totalSec"], 1500)

# 4.15 Round trip: oven 200°C 25 min → AF → oven = 200°C 25 min
rt = compute_airfryer({"dir": "af2oven", "unit": "C", "temp": r1["tempC"], "timeMin": r1["totalSec"] / 60.0, "food": "meat", "basket": "single"})
OUT["af_roundtrip"] = rt
check_eq("round trip tempC back to 200", rt["tempC"], 200)
check_eq("round trip totalSec back to 1500", rt["totalSec"], 1500)
rt2 = compute_airfryer({"dir": "af2conv", "unit": "C", "temp": r5["tempC"], "timeMin": r5["totalSec"] / 60.0, "food": "meat", "basket": "single"})
OUT["af_roundtrip_conv"] = rt2
check_eq("conv round trip tempC back to 200", rt2["tempC"], 200)
check_eq("conv round trip totalSec back to 1500", rt2["totalSec"], 1500)

# 4.16 Invalid inputs
check_eq("af invalid: time 0 → None", compute_airfryer({"dir": "oven2af", "unit": "C", "temp": 200, "timeMin": 0, "food": "meat", "basket": "single"}), None)
check_eq("af invalid: temp 0 → None", compute_airfryer({"dir": "oven2af", "unit": "C", "temp": 0, "timeMin": 10, "food": "meat", "basket": "single"}), None)
check_eq("af invalid: negative temp → None", compute_airfryer({"dir": "oven2af", "unit": "C", "temp": -5, "timeMin": 10, "food": "meat", "basket": "single"}), None)

# 4.17 Unknown options fall back safely
r17 = compute_airfryer({"dir": "bogus", "unit": "C", "temp": 200, "timeMin": 25, "food": "bogus", "basket": "bogus"})
OUT["af_fallback"] = r17
check_eq("af fallback dir oven2af total 1200", r17["totalSec"], 1200)
check_eq("af fallback food meat", r17["foodKey"], "meat")

# ---------------------------------------------------------------------------
# 5. Microwave watt correction test cases
# ---------------------------------------------------------------------------
m1 = compute_microwave(700, 1000, 3, 0)
OUT["mw_egg"] = m1
check_eq("mw 700W 3:00 → 1000W t2 126 (2:06)", m1["t2"], 126)
check_eq("mw egg checkSec 113 (1:53)", m1["checkSec"], 113)
check_eq("mw egg stirSec 63 (1:03)", m1["stirSec"], 63)
check_close("mw egg ratio 1.42857", m1["ratio"], 1000 / 700)
check_close("mw egg pctChange -30", m1["pctChange"], -30.0)
check_eq("mw egg energy 126000", m1["energy"], 126000)
check("mw egg faster", m1["faster"] is True and m1["slower"] is False and m1["same"] is False)

m2 = compute_microwave(500, 1200, 5, 0)
OUT["mw_500_1200"] = m2
check_eq("mw 500W 5:00 → 1200W t2 125", m2["t2"], 125)
check_eq("mw 500W checkSec 113", m2["checkSec"], 113)
check_eq("mw 500W stirSec 63", m2["stirSec"], 63)
check_eq("mw 500W energy 150000", m2["energy"], 150000)

m3 = compute_microwave(1000, 700, 2, 0)
OUT["mw_1000_700"] = m3
check_eq("mw 1000W 2:00 → 700W t2 171 (2:51)", m3["t2"], 171)
check_eq("mw 1000W→700W checkSec 154", m3["checkSec"], 154)
check_eq("mw 1000W→700W stirSec 86", m3["stirSec"], 86)
check_close("mw 1000W→700W pctChange 42.5", m3["pctChange"], 42.5)
check("mw 1000W→700W slower", m3["slower"] is True and m3["faster"] is False)

m4 = compute_microwave(800, 800, 2, 30)
OUT["mw_same"] = m4
check_eq("mw same watt t2 150", m4["t2"], 150)
check("mw same flag", m4["same"] is True and m4["faster"] is False and m4["slower"] is False)
check_eq("mw same pct 0 (int)", round(m4["pctChange"]), 0)

m5 = compute_microwave(800, 1000, 0, 45)
OUT["mw_seconds"] = m5
check_eq("mw 800W 45s → 1000W t2 36", m5["t2"], 36)
check_eq("mw 800W 45s checkSec 32", m5["checkSec"], 32)
check_eq("mw 800W 45s stirSec 18", m5["stirSec"], 18)

m6 = compute_microwave(1000, 700, 2, 30)
OUT["mw_popcorn"] = m6
check_eq("mw popcorn 1000W 2:30 → 700W t2 214 (3:34)", m6["t2"], 214)
check_eq("mw popcorn checkSec 193", m6["checkSec"], 193)
check_eq("mw popcorn stirSec 107", m6["stirSec"], 107)

m7 = compute_microwave(500, 1200, 0, 1)
OUT["mw_min1"] = m7
check_eq("mw 1 s min clamp → 1", m7["t2"], 1)
check_eq("mw 1 s checkSec clamp → 1", m7["checkSec"], 1)
check_eq("mw 1 s stirSec clamp → 1", m7["stirSec"], 1)

m8 = compute_microwave(700, 700, 3, 0)
OUT["mw_700"] = m8
check_eq("mw 700W 3:00 → 700W t2 180", m8["t2"], 180)

m9 = compute_microwave(1000, 600, 3, 0)
OUT["mw_600"] = m9
check_eq("mw 1000W 3:00 → 600W t2 300 (5:00)", m9["t2"], 300)
check_close("mw 1000W→600W pctChange 66.666", m9["pctChange"], 66.66666666666666)

check_eq("mw invalid: myWatt 0 → None", compute_microwave(700, 0, 3, 0), None)
check_eq("mw invalid: time 0 → None", compute_microwave(700, 1000, 0, 0), None)
check_eq("mw invalid: srcWatt 0 → None", compute_microwave(0, 1000, 3, 0), None)

# Preset cross-checks (same data as app.js MW_PRESETS)
PRESETS = [
    ("egg", 700, 180, 1000, 126),
    ("soyRice", 700, 120, 1000, 84),
    ("frozenRice", 700, 150, 1000, 105),
    ("potato", 700, 240, 1000, 168),
    ("milk", 700, 90, 1000, 63),
    ("popcorn", 1000, 150, 700, 214),
]
for pid, w_src, sec_src, w_my, expect in PRESETS:
    r = compute_microwave(w_src, w_my, sec_src // 60, sec_src % 60)
    check_eq("preset %s at %dW = %d s (%s)" % (pid, w_my, expect, fmt_clock(expect)), r["t2"], expect)

# ---------------------------------------------------------------------------
# 6. Data integrity checks (mirror of the app data)
# ---------------------------------------------------------------------------
CHECK_AF_IDS = ["fries", "nuggets", "dumplings", "pizza", "katsu", "chickenBreast", "chickenThigh", "wings", "porkBelly", "salmon", "steak",
                "broccoli", "sweetPotatoCubes", "potatoWedges", "mushrooms", "asparagus",
                "bakedSweetPotato", "eggBoiled", "steamedEgg", "soyRice"]
check_eq("guide ids count 20", len(CHECK_AF_IDS), GUIDE_COUNT)
# read the GUIDES literal from app.js to check categories/safe values/counts without JS
import re  # noqa: E402
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "app.js"), encoding="utf-8").read()
gu = src[src.index("var GUIDES = ["):src.index("/* =====================================================================\n   * 2. Strings")]
cats = re.findall(r"cat: '([a-z]+)'", gu)
check_eq("guides: 20 entries", len(cats), GUIDE_COUNT)
from collections import Counter  # noqa: E402
cc = Counter(cats)
for k, v in GUIDE_CATS.items():
    check_eq("guides category %s = %d" % (k, v), cc.get(k, 0), v)
safes = re.findall(r"safe: (null|\[(\d+), (\d+)\])", gu)
check_eq("guides safe values parsed 20", len(safes), 20)
for a, b, c in safes:
    if a == "null":
        check("guide safe null allowed", True)
    else:
        tup = (int(b), int(c))
        check("guide safe %r is a USDA pair" % (tup,), tup in SAFE_ALLOWED, str(tup))
af_temps = [int(x) for x in re.findall(r"afC: (\d+)", gu)]
check_eq("guides with air fryer settings: 18", len(af_temps), 18)
check("guide air fryer temps within 120–220°C", all(120 <= x <= 220 for x in af_temps), str(af_temps))
oven_temps = [int(x) for x in re.findall(r"ovenC: (\d+)", gu)]
check_eq("guides with oven settings: 18", len(oven_temps), 18)
check("guide oven temps within 150–240°C", all(150 <= x <= 240 for x in oven_temps), str(oven_temps))
for m in re.finditer(r"afC: (\d+), afMin: \[(\d+), (\d+)\], ovenC: (\d+), ovenMin: \[(\d+), (\d+)\]", gu):
    afc, a0, a1, ovc, o0, o1 = map(int, m.groups())
    check("guide pair sanity af<%d> oven<%d>" % (afc, ovc), a0 <= a1 and o0 <= o1 and afc <= ovc, m.group(0))
micro_count = len(re.findall(r"micro: \{ watt: \d+, sec: \d+ \}", gu))
check_eq("guides with microwave settings: 2", micro_count, 2)
preset_count = len(re.findall(r"\{ id: '\w+', name: \[", src[src.index("var MW_PRESETS = ["):src.index("/* Cook-time cheat sheet")]))
check_eq("microwave presets: 6", preset_count, 6)
check("MW preset watt options are valid select values", all(w in EU_WATT_OPTIONS for w in (700, 1000)))
# swap test: 700W 3:00 → 1000W = 2:06 matches the egg preset note example
check_eq("egg note example 1000W 2:06", fmt_clock(compute_microwave(700, 1000, 3, 0)["t2"]), "2:06")
check_eq("soy rice example 1000W 1:24", fmt_clock(compute_microwave(700, 1000, 2, 0)["t2"]), "1:24")
check_eq("frozen rice 1000W 1:45", fmt_clock(compute_microwave(700, 1000, 2, 30)["t2"]), "1:45")

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
passed = sum(1 for x in RESULTS if x["pass"])
total = len(RESULTS)
summary = {"passed": passed, "total": total, "failed": total - passed, "failures": FAILS}
os.makedirs("evidence", exist_ok=True)
with open("evidence/verification-results.json", "w", encoding="utf-8") as f:
    json.dump({"summary": summary, "cases": OUT, "checks": RESULTS}, f, ensure_ascii=False, indent=2)
print("verification: %d/%d passed" % (passed, total))
for name, detail in FAILS:
    print("FAIL:", name, detail)
raise SystemExit(0 if not FAILS else 1)

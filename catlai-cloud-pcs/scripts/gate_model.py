#!/usr/bin/env python3
"""
gate_model.py — Deterministic Fluid Queue & Discrete-Event Simulation (DES)
===========================================================================
Course: INS3229 - Applied Information Technology in Logistics (Group 12)
Owner:  Tong Thi Thanh Tuyen (23070002) — Section 4.1–4.2, 4.6 & Appendix B
        Tran Ha Anh (23070526)          — Section 4.3, 4.5, 4.7 (KPI 3–4, CBA)
        Luu Bao Chau (23070252)         — Section 4.4 (KPI 5 Idling CO2)

Pure Python standard-library implementation (`random`, `heapq`, `bisect`,
`math`, `statistics`) matching Appendix B of Group 12's Final Report:
  - Deterministic fluid queue: Equations (2)–(4)
  - Discrete-event simulation (200 days, seed 12): Equations (5)–(7)
    * Multi-lane FIFO recursion: S_i = max(a_i, min_k F_k), W_i = S_i - a_i
    * Nearest-slot booking: q_t = floor(rho* * mu), ties go to the later slot
    * Compliance rule: arrives in booked slot b_i with prob c, else p_i
  - Three-step verification against Fluid Model (Table 20: W_bar = 19.4679 min,
    -0.50% vs Fluid 19.5662 min; Qmax = 111 trucks)
  - KPI 1–5 (Equations 8–13) and 10-year Cost–Benefit Model (Equations 14–16)
"""

from __future__ import annotations

import bisect
import heapq
import math
import random
import statistics
from typing import Any

SLOT_LABELS: list[str] = [f"{h:02d}:00–{h + 1:02d}:00" for h in range(6, 22)]

AS_IS_PT_PCT: list[float] = [
    5.0, 5.0, 8.0, 11.0,
    11.0, 6.0, 3.0, 6.0,
    10.0, 10.0, 8.0, 6.0,
    4.0, 3.0, 2.0, 2.0,
]

# Official 200-day (seed 12) reference outputs from Group12_Final_Model.xlsx (DES_Results)
OFFICIAL_DES_REFERENCE: dict[str, dict[str, Any]] = {
    "S0_as_is": {
        "code": "S0",
        "label": "S0 As-is",
        "wBar": 23.4776,
        "ciHalfWidth": 0.9832,
        "qmax": 120.975,
        "qmax95": 158,
        "shareOver30m": 0.3704,
        "trucksMoved": 0.0,
        "meanShiftHours": 0.0,
        "s": 3.0,
        "cv": 0.5,
        "mu": 120.0,
        "quota": None,
        "rhoStar": None,
        "compliance": None,
        "passSharePhi": 0.0,
    },
    "S1_pcs_only": {
        "code": "S1",
        "label": "S1 PCS only",
        "wBar": 0.6691,
        "ciHalfWidth": 0.0471,
        "qmax": 10.97,
        "qmax95": 24,
        "shareOver30m": 0.0,
        "trucksMoved": 0.0,
        "meanShiftHours": 0.0,
        "s": 2.0,
        "cv": 0.3,
        "mu": 180.0,
        "quota": None,
        "rhoStar": None,
        "compliance": None,
        "passSharePhi": 0.9,
    },
    "S2_tas_only": {
        "code": "S2",
        "label": "S2 TAS only",
        "wBar": 1.1516,
        "ciHalfWidth": 0.0402,
        "qmax": 8.99,
        "qmax95": 16,
        "shareOver30m": 0.0,
        "trucksMoved": 0.2728,
        "meanShiftHours": 0.9828,
        "s": 3.0,
        "cv": 0.5,
        "mu": 120.0,
        "quota": 102,
        "rhoStar": 0.85,
        "compliance": 0.85,
        "passSharePhi": 0.0,
    },
    "S3_to_be": {
        "code": "S3",
        "label": "S3 To-be (PCS + TAS)",
        "wBar": 0.3124,
        "ciHalfWidth": 0.0118,
        "qmax": 4.535,
        "qmax95": 10,
        "shareOver30m": 0.0,
        "trucksMoved": 0.0388,
        "meanShiftHours": 0.0396,
        "s": 2.0,
        "cv": 0.3,
        "mu": 180.0,
        "quota": 153,
        "rhoStar": 0.85,
        "compliance": 0.85,
        "passSharePhi": 0.9,
    },
}

OFFICIAL_SENSITIVITY_REFERENCE: dict[str, Any] = {
    "cbaCaseRuns": [
        {"case": "Pessimistic", "wBar": 1.0669, "s": 2.5, "compliance": 0.60, "qmax": 11.45},
        {"case": "Base", "wBar": 0.3124, "s": 2.0, "compliance": 0.85, "qmax": 4.54},
        {"case": "Optimistic", "wBar": 0.1714, "s": 1.75, "compliance": 0.95, "qmax": 2.98},
    ],
    "demandGrowth": [
        {"trucksPerDay": 1256, "deltaPct": -20, "asIs": 4.712, "pcsOnly": 0.144, "tasOnly": 0.764, "toBe": 0.132},
        {"trucksPerDay": 1413, "deltaPct": -10, "asIs": 11.638, "pcsOnly": 0.289, "tasOnly": 0.988, "toBe": 0.220},
        {"trucksPerDay": 1570, "deltaPct": 0, "asIs": 23.478, "pcsOnly": 0.669, "tasOnly": 1.152, "toBe": 0.312},
        {"trucksPerDay": 1727, "deltaPct": 10, "asIs": 46.781, "pcsOnly": 1.738, "tasOnly": 3.126, "toBe": 0.418},
        {"trucksPerDay": 1884, "deltaPct": 20, "asIs": 77.755, "pcsOnly": 4.156, "tasOnly": 18.580, "toBe": 0.492},
        {"trucksPerDay": 2041, "deltaPct": 30, "asIs": 110.493, "pcsOnly": 8.246, "tasOnly": 55.579, "toBe": 0.578},
        {"trucksPerDay": 2198, "deltaPct": 40, "asIs": 141.943, "pcsOnly": 13.890, "tasOnly": 92.200, "toBe": 0.659},
    ],
    "compliance": [
        {"compliance": 0.50, "tasOnly": 5.721, "toBe": 0.388, "toBePlus30Pct": 1.766},
        {"compliance": 0.60, "tasOnly": 3.637, "toBe": 0.361, "toBePlus30Pct": 1.173},
        {"compliance": 0.70, "tasOnly": 2.176, "toBe": 0.339, "toBePlus30Pct": 0.818},
        {"compliance": 0.80, "tasOnly": 1.378, "toBe": 0.320, "toBePlus30Pct": 0.629},
        {"compliance": 0.85, "tasOnly": 1.152, "toBe": 0.312, "toBePlus30Pct": 0.578},
        {"compliance": 0.90, "tasOnly": 1.023, "toBe": 0.306, "toBePlus30Pct": 0.541},
        {"compliance": 1.00, "tasOnly": 0.902, "toBe": 0.294, "toBePlus30Pct": 0.499},
    ],
    "quotaTradeoff": [
        {"rhoStar": 0.65, "wBar": 0.1165, "trucksMoved": 0.1784, "wBarPlus30Pct": 0.2699, "movedPlus30Pct": 0.2725},
        {"rhoStar": 0.75, "wBar": 0.1943, "trucksMoved": 0.0948, "wBarPlus30Pct": 0.2990, "movedPlus30Pct": 0.2579},
        {"rhoStar": 0.85, "wBar": 0.3124, "trucksMoved": 0.0388, "wBarPlus30Pct": 0.5775, "movedPlus30Pct": 0.1715},
        {"rhoStar": 0.95, "wBar": 0.4864, "trucksMoved": 0.0092, "wBarPlus30Pct": 1.3509, "movedPlus30Pct": 0.1057},
        {"rhoStar": 1.00, "wBar": 0.5904, "trucksMoved": 0.0030, "wBarPlus30Pct": 2.5487, "movedPlus30Pct": 0.0784},
    ],
    "serviceTimeWithPass": [
        {"s": 1.5, "pcsOnly": 0.070, "toBe": 0.071},
        {"s": 2.0, "pcsOnly": 0.669, "toBe": 0.312},
        {"s": 2.5, "pcsOnly": 6.267, "toBe": 0.612},
        {"s": 3.0, "pcsOnly": 22.216, "toBe": 0.994},
    ],
}


# ---------------------------------------------------------------------------
# 1. Deterministic Fluid Queue Model — Equations (2)–(4)
# ---------------------------------------------------------------------------

def fluid_queue(
    daily_trucks_n: float = 1570.0,
    lanes_l: int = 6,
    service_time_s: float = 3.0,
    pt_pct: list[float] | None = None,
) -> dict[str, Any]:
    """
    Evaluates the 16-slot deterministic fluid queue (Equations 2–4).
    - At s = 3.0 min (mu = 120/h): W_bar = 19.56623 min (19.6), Qmax = 111.0
    - At s = 2.0 min (mu = 180/h): W_bar = 0.0 min, Qmax = 0.0
    """
    shares = pt_pct if pt_pct is not None else AS_IS_PT_PCT
    mu = (60.0 * lanes_l) / service_time_s
    q_prev = 0.0
    slots: list[dict[str, Any]] = []
    weighted_wait_sum = 0.0
    q_max = 0.0

    for idx, pct in enumerate(shares):
        a_t = daily_trucks_n * (pct / 100.0)
        rho_t = a_t / mu
        q_t = max(0.0, q_prev + a_t - mu)
        if q_prev + a_t >= mu:
            q_bar_t = (q_prev + q_t) / 2.0
        else:
            denom = 2.0 * (mu - a_t)
            q_bar_t = (q_prev * q_prev) / denom if denom > 1e-12 else 0.0
        w_t = (60.0 * q_bar_t) / mu
        at_wt = a_t * w_t
        weighted_wait_sum += at_wt
        q_max = max(q_max, q_t)

        slots.append({
            "slotIndex": idx,
            "slotNumber": idx + 1,
            "label": SLOT_LABELS[idx],
            "ptPct": pct,
            "arrivals": round(a_t, 4),
            "rho": round(rho_t, 6),
            "queueStart": round(q_prev, 4),
            "queueEnd": round(q_t, 4),
            "meanQueue": round(q_bar_t, 6),
            "waitMin": round(w_t, 6),
            "arrivalWeightedWait": round(at_wt, 4),
        })
        q_prev = q_t

    w_bar = weighted_wait_sum / daily_trucks_n
    return {
        "N": daily_trucks_n,
        "L": lanes_l,
        "s": service_time_s,
        "mu": mu,
        "wBarExact": w_bar,
        "wBarRounded": round(w_bar, 2),
        "wBar1dp": round(w_bar, 1),
        "qmax": round(q_max, 2),
        "totalTruckWaitMin": round(weighted_wait_sum, 4),
        "slots": slots,
    }


# ---------------------------------------------------------------------------
# 2. Multi-Lane FIFO Queue Recursion (Eq. 5) & Nearest-Slot Booking (Eqs. 6–7)
# ---------------------------------------------------------------------------

def serve_fifo_lanes(
    arrival_times_min: list[float],
    service_times_min: list[float],
    lanes_l: int = 6,
) -> tuple[list[float], list[float]]:
    """
    Equation (5): S_i = max(a_i, min_{k=1..L} F_k), F_{k*} <- S_i + s_i, W_i = S_i - a_i
    Uses `heapq` min-heap for O(n log L) multi-lane FIFO scheduling.
    """
    free_at = [0.0] * lanes_l
    heapq.heapify(free_at)
    starts: list[float] = []
    waits: list[float] = []

    for a_i, s_i in zip(arrival_times_min, service_times_min):
        earliest_lane_free = heapq.heappop(free_at)
        s_start = a_i if a_i >= earliest_lane_free else earliest_lane_free
        starts.append(s_start)
        waits.append(s_start - a_i)
        heapq.heappush(free_at, s_start + s_i)

    return starts, waits


def verify_deterministic_des(
    daily_trucks_n: int = 1570,
    lanes_l: int = 6,
    service_time_s: float = 3.0,
    pt_pct: list[float] | None = None,
) -> dict[str, Any]:
    """
    Table 20 Step 1 Verification: With randomness switched off, evenly spaced
    arrivals along the arrival rate profile (midpoint inverse-CDF) and constant
    service time s = 3.0 min, reproduces W_bar = 19.4679 min (-0.50% vs Fluid
    19.5662 min) and Qmax = 111 trucks.
    """
    shares = pt_pct if pt_pct is not None else AS_IS_PT_PCT
    rates_per_min = [daily_trucks_n * (p / 100.0) / 60.0 for p in shares]

    arrivals: list[float] = []
    slot = 0
    cum_trucks = 0.0
    for i in range(daily_trucks_n):
        target = i + 0.5
        while slot < 15 and cum_trucks + rates_per_min[slot] * 60.0 <= target:
            cum_trucks += rates_per_min[slot] * 60.0
            slot += 1
        t_in_slot = (target - cum_trucks) / rates_per_min[slot]
        arrivals.append(slot * 60.0 + t_in_slot)

    services = [service_time_s] * daily_trucks_n
    starts, waits = serve_fifo_lanes(arrivals, services, lanes_l=lanes_l)
    end_queues = [
        sum(1 for a, st in zip(arrivals, starts) if a <= (t + 1) * 60.0 < st)
        for t in range(16)
    ]

    fluid_ref = fluid_queue(daily_trucks_n, lanes_l, service_time_s, shares)
    w_des = statistics.fmean(waits)
    rel_diff = (w_des - fluid_ref["wBarExact"]) / fluid_ref["wBarExact"]

    return {
        "fluidWBarMin": round(fluid_ref["wBarExact"], 4),
        "desDeterministicWBarMin": round(w_des, 4),
        "relativeDiff": round(rel_diff, 6),
        "relativeDiffPct": round(rel_diff * 100.0, 2),
        "fluidQmax": int(round(fluid_ref["qmax"])),
        "desDeterministicQmax": max(end_queues),
        "endOfSlotQueues": end_queues,
    }


def draw_poisson(rng: random.Random, lam: float) -> int:
    """Draws Poisson(lam) using exact exponential inter-arrival summation."""
    if lam <= 0.0:
        return 0
    total = 0.0
    count = 0
    while True:
        total += rng.expovariate(lam)
        if total > 1.0:
            return count
        count += 1


def book_nearest_slots_eq6(
    rng: random.Random,
    preferred_slots: list[int],
    quota_per_slot: int,
) -> list[int]:
    """
    Equation (6): Each truck books its preferred slot p_i if quota remains,
    otherwise the nearest slot with spare quota, ties going to the later slot:
        b_i = argmin_{t: n_t < q_t} |t - p_i|   (ties -> larger t)
    Trucks book in random order. If all 16 slots are full (overflow day under
    high demand sensitivity), unbooked trucks remain at their preferred slot.
    """
    n = len(preferred_slots)
    order = list(range(n))
    rng.shuffle(order)

    booked_counts = [0] * 16
    booked_slots = list(preferred_slots)

    for idx in order:
        p_i = preferred_slots[idx]
        if booked_counts[p_i] < quota_per_slot:
            b_i = p_i
            booked_counts[b_i] += 1
        else:
            free_slots = [t for t in range(16) if booked_counts[t] < quota_per_slot]
            if free_slots:
                b_i = min(free_slots, key=lambda t: (abs(t - p_i), -t))
                booked_counts[b_i] += 1
            else:
                b_i = p_i
        booked_slots[idx] = b_i

    return booked_slots


def generate_day_schedule(
    rng: random.Random,
    daily_trucks_n: float = 1570.0,
    lanes_l: int = 6,
    service_time_s: float = 3.0,
    service_cv: float = 0.5,
    rho_star: float | None = None,
    compliance_c: float = 0.85,
    pt_pct: list[float] | None = None,
) -> dict[str, Any]:
    """
    Generates one simulated day's arrivals, bookings, compliance outcomes, and
    Gamma service durations following Appendix B (Equations 5–7).
    """
    shares = pt_pct if pt_pct is not None else AS_IS_PT_PCT
    cum_weights: list[float] = []
    acc = 0.0
    for p in shares:
        acc += p / 100.0
        cum_weights.append(acc)

    n_trucks = draw_poisson(rng, daily_trucks_n)
    preferred_slots = [
        min(bisect.bisect_left(cum_weights, rng.random()), 15)
        for _ in range(n_trucks)
    ]

    mu = (60.0 * lanes_l) / service_time_s
    quota = math.floor(rho_star * mu) if rho_star is not None else None

    if quota is not None:
        booked_slots = book_nearest_slots_eq6(rng, preferred_slots, quota)
        # Equation (7): arrives in b_i with prob c, else p_i
        arrival_slots = [
            booked_slots[i] if rng.random() < compliance_c else preferred_slots[i]
            for i in range(n_trucks)
        ]
        moved_flags = [1 if booked_slots[i] != preferred_slots[i] else 0 for i in range(n_trucks)]
        shift_hours = [abs(booked_slots[i] - preferred_slots[i]) for i in range(n_trucks)]
    else:
        booked_slots = list(preferred_slots)
        arrival_slots = list(preferred_slots)
        moved_flags = [0] * n_trucks
        shift_hours = [0] * n_trucks

    # Uniform arrival inside chosen 60-minute slot, then sorted chronologically
    indexed_arrivals = sorted(
        (arrival_slots[i] * 60.0 + rng.random() * 60.0, arrival_slots[i], i)
        for i in range(n_trucks)
    )
    arrival_times = [item[0] for item in indexed_arrivals]
    sorted_arrival_slots = [item[1] for item in indexed_arrivals]

    # Gamma service times with exact mean s and coefficient of variation CV
    if service_cv > 0.0:
        alpha = 1.0 / (service_cv * service_cv)
        beta = service_time_s * (service_cv * service_cv)
        service_times = [rng.gammavariate(alpha, beta) for _ in range(n_trucks)]
    else:
        service_times = [service_time_s] * n_trucks

    pref_counts = [0] * 16
    booked_counts = [0] * 16
    actual_counts = [0] * 16
    for i in range(n_trucks):
        pref_counts[preferred_slots[i]] += 1
        booked_counts[booked_slots[i]] += 1
        actual_counts[arrival_slots[i]] += 1

    return {
        "n_trucks": n_trucks,
        "quota": quota,
        "arrival_times": arrival_times,
        "sorted_arrival_slots": sorted_arrival_slots,
        "service_times": service_times,
        "pref_counts": pref_counts,
        "booked_counts": booked_counts,
        "actual_counts": actual_counts,
        "moved_share": (sum(moved_flags) / n_trucks) if n_trucks > 0 else 0.0,
        "mean_shift_h": (sum(shift_hours) / n_trucks) if n_trucks > 0 else 0.0,
    }


def simulate_des_scenario(
    daily_trucks_n: float = 1570.0,
    lanes_l: int = 6,
    service_time_s: float = 3.0,
    service_cv: float = 0.5,
    rho_star: float | None = None,
    compliance_c: float = 0.85,
    days: int = 200,
    seed: int = 12,
    grid_step_min: int = 15,
) -> dict[str, Any]:
    """
    Runs 200 simulated days (seed 12) for one scenario using Equations (5)–(7).
    Computes daily W_bar, 95% CI half-width, Qmax, 95th-pct day Qmax, share >30m,
    trucks moved, per-slot arrivals/queues/waits, and Figure 7 intra-day queue curve.
    """
    rng = random.Random(seed)
    grid_times = list(range(0, 960 + grid_step_min, grid_step_min))  # 0..960 min (06:00..22:00)
    grid_queue_sums = [0.0] * len(grid_times)

    day_mean_waits: list[float] = []
    day_qmax_list: list[int] = []
    day_over30_list: list[float] = []
    day_moved_list: list[float] = []
    day_shift_list: list[float] = []

    slot_pref_sums = [0.0] * 16
    slot_booked_sums = [0.0] * 16
    slot_actual_sums = [0.0] * 16
    slot_end_q_samples: list[list[int]] = [[] for _ in range(16)]
    slot_wait_means: list[list[float]] = [[] for _ in range(16)]

    for _ in range(days):
        sched = generate_day_schedule(
            rng=rng,
            daily_trucks_n=daily_trucks_n,
            lanes_l=lanes_l,
            service_time_s=service_time_s,
            service_cv=service_cv,
            rho_star=rho_star,
            compliance_c=compliance_c,
        )
        arr_times = sched["arrival_times"]
        srv_times = sched["service_times"]
        arr_slots = sched["sorted_arrival_slots"]

        starts, waits = serve_fifo_lanes(arr_times, srv_times, lanes_l=lanes_l)

        day_mean_waits.append(statistics.fmean(waits) if waits else 0.0)
        day_over30_list.append(
            (sum(1 for w in waits if w > 30.0) / len(waits)) if waits else 0.0
        )
        day_moved_list.append(sched["moved_share"])
        day_shift_list.append(sched["mean_shift_h"])

        for s_idx in range(16):
            slot_pref_sums[s_idx] += sched["pref_counts"][s_idx]
            slot_booked_sums[s_idx] += sched["booked_counts"][s_idx]
            slot_actual_sums[s_idx] += sched["actual_counts"][s_idx]

        # Per-slot waits
        by_slot_w: list[list[float]] = [[] for _ in range(16)]
        for sl, w_val in zip(arr_slots, waits):
            by_slot_w[sl].append(w_val)
        for s_idx in range(16):
            slot_wait_means[s_idx].append(
                statistics.fmean(by_slot_w[s_idx]) if by_slot_w[s_idx] else 0.0
            )

        # End-of-slot queues Q_t (t = 1..16 at 60, 120, ..., 960 min)
        end_qs: list[int] = []
        for s_idx in range(16):
            boundary = (s_idx + 1) * 60.0
            # Bisect right on sorted arrival_times for fast count of a_i <= boundary < S_i
            right_idx = bisect.bisect_right(arr_times, boundary)
            q_cnt = sum(1 for k in range(right_idx) if starts[k] > boundary)
            end_qs.append(q_cnt)
            slot_end_q_samples[s_idx].append(q_cnt)
        day_qmax_list.append(max(end_qs) if end_qs else 0)

        # Intra-day queue trajectory (Figure 7)
        for g_idx, tau in enumerate(grid_times):
            right_idx = bisect.bisect_right(arr_times, float(tau))
            q_tau = sum(1 for k in range(right_idx) if starts[k] > float(tau))
            grid_queue_sums[g_idx] += q_tau

    w_mean = statistics.fmean(day_mean_waits)
    w_sd = statistics.stdev(day_mean_waits) if days > 1 else 0.0
    ci_half = 1.96 * w_sd / math.sqrt(days)

    sorted_qmax = sorted(day_qmax_list)
    q95_idx = min(int(math.floor(0.95 * (days - 1))), days - 1)

    slots_summary: list[dict[str, Any]] = []
    for s_idx in range(16):
        q_samples = sorted(slot_end_q_samples[s_idx])
        w_samples = sorted(slot_wait_means[s_idx])
        p95_pos = min(int(math.floor(0.95 * (len(q_samples) - 1))), len(q_samples) - 1)
        slots_summary.append({
            "slotIndex": s_idx,
            "slotNumber": s_idx + 1,
            "label": SLOT_LABELS[s_idx],
            "preferredArrivals": round(slot_pref_sums[s_idx] / days, 2),
            "bookedArrivals": round(slot_booked_sums[s_idx] / days, 2),
            "actualArrivals": round(slot_actual_sums[s_idx] / days, 2),
            "desMeanEndQueue": round(statistics.fmean(q_samples), 2),
            "desP95EndQueue": round(float(q_samples[p95_pos]), 2),
            "desMeanWaitMin": round(statistics.fmean(w_samples), 2),
            "desP95WaitMin": round(float(w_samples[p95_pos]), 2),
        })

    intraday_curve = [
        {
            "minuteFrom0600": tau,
            "timeLabel": f"{6 + tau // 60:02d}:{tau % 60:02d}",
            "meanQueue": round(grid_queue_sums[g_idx] / days, 2),
        }
        for g_idx, tau in enumerate(grid_times)
    ]

    mean_moved = statistics.fmean(day_moved_list)
    mean_shift = statistics.fmean(day_shift_list)

    return {
        "days": days,
        "seed": seed,
        "wBar": round(w_mean, 4),
        "ciHalfWidth": round(ci_half, 4),
        "qmax": round(statistics.fmean(day_qmax_list), 3),
        "qmax95": int(sorted_qmax[q95_idx]),
        "shareOver30m": round(statistics.fmean(day_over30_list), 4),
        "trucksMoved": round(mean_moved, 4),
        "meanShiftHours": round(mean_shift, 4),
        "meanShiftMovedHours": round(mean_shift / mean_moved, 2) if mean_moved > 1e-6 else 0.0,
        "slots": slots_summary,
        "intradayCurve": intraday_curve,
    }


# ---------------------------------------------------------------------------
# 3. KPI 1–5 (Equations 8–13) & 10-Year Cost–Benefit Model (Equations 14–16)
# ---------------------------------------------------------------------------

def evaluate_kpis_from_wait(
    w_bar_min: float,
    qmax_trucks: float,
    service_time_s: float,
    pass_share_phi: float,
    platform_fee_fp: float = 2937.30532435319,
    yard_time_min: float = 30.0,
    gate_out_min: float = 2.0,
    idle_yard_min: float = 12.0,
    error_manual_em: float = 0.08,
    error_pass_ev: float = 0.01,
    entries_manual: float = 4.0,
    entries_pcs: float = 1.0,
    entry_time_te: float = 3.0,
    do_check_manual: float = 10.0,
    do_check_pcs: float = 2.0,
    exception_time_tx: float = 20.0,
    clerical_wage_h: float = 50000.0,
    paper_cost_cp: float = 2000.0,
    fuel_rate_f: float = 3.1,
    co2_ef: float = 2.68,
    cluster_n: float = 1570.0,
) -> dict[str, Any]:
    """Evaluates Final Report Equations (8)–(13) exactly as in the KPIs sheet."""
    ttt = w_bar_min + service_time_s + yard_time_min + gate_out_min  # Eq. (8)
    px = pass_share_phi * error_pass_ev + (1.0 - pass_share_phi) * error_manual_em  # Eq. (11)
    ftr_pct = (1.0 - px) * 100.0  # Eq. (10)

    ne = pass_share_phi * entries_pcs + (1.0 - pass_share_phi) * entries_manual  # Eq. (11)
    tr = pass_share_phi * do_check_pcs + (1.0 - pass_share_phi) * do_check_manual  # Eq. (11)
    clerical_min = ne * entry_time_te + tr + px * exception_time_tx

    labour_vnd = clerical_min * (clerical_wage_h / 60.0)
    paper_vnd = (1.0 - pass_share_phi) * paper_cost_cp
    fee_vnd = pass_share_phi * platform_fee_fp
    cadmin_without_fee = labour_vnd + paper_vnd
    cadmin_vnd = cadmin_without_fee + fee_vnd  # Eq. (12)

    t_idle = w_bar_min + idle_yard_min  # Eq. (13)
    e_idle = (t_idle / 60.0) * fuel_rate_f * co2_ef  # Eq. (13)
    cluster_t_co2_day = (cluster_n * e_idle) / 1000.0

    return {
        "wBarMin": round(w_bar_min, 4),
        "serviceTimeMin": service_time_s,
        "kpi1_tttMin": round(ttt, 4),
        "kpi2_qmaxTrucks": round(qmax_trucks, 3),
        "passSharePhi": pass_share_phi,
        "errorSharePx": round(px, 4),
        "kpi3_ftrPct": round(ftr_pct, 2),
        "manualEntriesNe": round(ne, 2),
        "doCheckMinTr": round(tr, 2),
        "clericalMin": round(clerical_min, 2),
        "labourVnd": round(labour_vnd, 2),
        "paperVnd": round(paper_vnd, 2),
        "platformFeeVnd": round(fee_vnd, 2),
        "cadminWithoutFeeVnd": round(cadmin_without_fee, 2),
        "kpi4_cadminVnd": round(cadmin_vnd, 2),
        "idleTimeMin": round(t_idle, 4),
        "kpi5_eidleKg": round(e_idle, 6),
        "clusterCo2TonnesPerDay": round(cluster_t_co2_day, 2),
    }


def evaluate_ten_year_cba() -> dict[str, Any]:
    """
    Reproduces Final Report Section 4.7 (Tables 26–28 & CBA sheet, Eqs. 14–16):
      - Low / Base / High CAPEX: 14.62 / 32.47 / 102.16 bn VND
      - Low / Base / High OPEX:  5.135 / 10.54 / 26.55 bn VND/yr
      - Cost-recovery fee f_p:   1,395 / 2,937 / 8,014 VND/container
      - Pessimistic / Base / Optimistic 10-year NPV: 920 / 2,929 / 3,658 bn VND
      - BCR: 4.5 / 31.1 / 80.2
    """
    r = 0.10
    horizon = 10
    visits_v = 16400 * 365  # 5,986,000 visits/year
    crf = r / (1.0 - (1.0 + r) ** (-horizon))  # 0.162745395

    cost_levels = {
        "Low": {"pm": 180, "pm_cost_m": 45, "onboard_bn": 2.0, "lanes": 30, "cont": 0.10, "host_bn": 1.2, "maint_sh": 0.15, "ops_staff": 5, "sec_bn": 0.8},
        "Base": {"pm": 300, "pm_cost_m": 57, "onboard_bn": 3.5, "lanes": 60, "cont": 0.20, "host_bn": 2.5, "maint_sh": 0.20, "ops_staff": 8, "sec_bn": 1.5},
        "High": {"pm": 500, "pm_cost_m": 110, "onboard_bn": 7.0, "lanes": 120, "cont": 0.30, "host_bn": 5.0, "maint_sh": 0.25, "ops_staff": 12, "sec_bn": 3.0},
    }

    costs_out: dict[str, Any] = {}
    for lvl, spec in cost_levels.items():
        build_bn = (spec["pm"] * spec["pm_cost_m"]) / 1000.0
        gate_bn = (spec["lanes"] * 40.0) / 1000.0
        direct_bn = build_bn + spec["onboard_bn"] + gate_bn
        # Cybersecurity share is 15% of pre-contingency investment: cyber = 0.15 / 0.85 * direct
        cyber_bn = direct_bn * (0.15 / 0.85)
        contingency_bn = (direct_bn + cyber_bn) * spec["cont"]
        capex_bn = direct_bn + cyber_bn + contingency_bn

        maint_bn = build_bn * spec["maint_sh"]
        ops_bn = (spec["ops_staff"] * 30.0 * 12.0) / 1000.0
        upkeep_bn = gate_bn * 0.10
        opex_bn = spec["host_bn"] + maint_bn + ops_bn + spec["sec_bn"] + upkeep_bn
        annualised_bn = capex_bn * crf + opex_bn
        fp_vnd = (annualised_bn * 1e9) / (0.90 * visits_v)

        costs_out[lvl] = {
            "buildBn": round(build_bn, 3),
            "onboardingBn": spec["onboard_bn"],
            "gateHardwareBn": round(gate_bn, 3),
            "cybersecurityBn": round(cyber_bn, 4),
            "contingencyBn": round(contingency_bn, 4),
            "capexBn": round(capex_bn, 4),
            "opexBn": round(opex_bn, 4),
            "annualisedCostBn": round(annualised_bn, 4),
            "costRecoveryFeeVnd": round(fp_vnd, 2),
        }

    # As-Is baseline for whole-terminal CBA comparison
    w_as_is = 23.4776
    s_as_is = 3.0
    cadmin_as_is = 21666.6666666667
    diesel_price = 26820.0
    fuel_f = 3.1

    cases_spec = [
        ("Pessimistic", "High", 1.0669, 2.5, 0.75, 17000000.0, 0.50),
        ("Base", "Base", 0.3124, 2.0, 0.90, 25000000.0, 1.00),
        ("Optimistic", "Low", 0.1714, 1.75, 0.95, 35000000.0, 1.00),
    ]
    ramps = [0.3, 0.7] + [1.0] * 8

    cases_out: dict[str, Any] = {}
    for cname, cost_key, w_tobe, s_tobe, phi, wage_month, realised_share in cases_spec:
        c_info = costs_out[cost_key]
        capex = c_info["capexBn"]
        opex = c_info["opexBn"]

        delta_ttt = (w_as_is + s_as_is) - (w_tobe + s_tobe)
        delta_idle = w_as_is - w_tobe
        v_d = wage_month / 208.0

        kpi_tobe = evaluate_kpis_from_wait(
            w_bar_min=w_tobe,
            qmax_trucks=0.0,
            service_time_s=s_tobe,
            pass_share_phi=phi,
            platform_fee_fp=0.0,
        )
        cadmin_tobe_nofee = kpi_tobe["cadminWithoutFeeVnd"]

        driver_ben = (delta_ttt / 60.0) * v_d * realised_share
        diesel_ben = (delta_idle / 60.0) * fuel_f * diesel_price * realised_share
        clerical_ben = (cadmin_as_is - cadmin_tobe_nofee) * realised_share
        visit_ben = driver_ben + diesel_ben + clerical_ben
        annual_ben_bn = (visits_v * visit_ben) / 1e9

        pv_ben = sum((ramps[t - 1] * annual_ben_bn) / ((1.0 + r) ** t) for t in range(1, horizon + 1))
        pv_opex = sum(opex / ((1.0 + r) ** t) for t in range(1, horizon + 1))
        pv_costs = capex + pv_opex
        npv_bn = pv_ben - pv_costs
        bcr = pv_ben / pv_costs

        cum = -capex
        payback_year = None
        cashflows: list[dict[str, Any]] = [{"year": 0, "pvNetBn": round(-capex, 3), "cumulativeBn": round(cum, 3)}]
        for t in range(1, horizon + 1):
            pv_net = ((ramps[t - 1] * annual_ben_bn) - opex) / ((1.0 + r) ** t)
            cum += pv_net
            if payback_year is None and cum >= 0.0:
                payback_year = t
            cashflows.append({
                "year": t,
                "ramp": ramps[t - 1],
                "pvNetBn": round(pv_net, 3),
                "cumulativeBn": round(cum, 3),
            })

        cases_out[cname] = {
            "costLevel": cost_key,
            "capexBn": round(capex, 2),
            "opexBn": round(opex, 2),
            "annualBenefitFullUseBn": round(annual_ben_bn, 2),
            "benefitPerVisitVnd": round(visit_ben, 2),
            "driverTimeVnd": round(driver_ben, 2),
            "idlingDieselVnd": round(diesel_ben, 2),
            "clericalPaperVnd": round(clerical_ben, 2),
            "pvBenefitsBn": round(pv_ben, 2),
            "pvCostsBn": round(pv_costs, 2),
            "npvBn": round(npv_bn, 2),
            "bcr": round(bcr, 2),
            "paybackYear": f"Year {payback_year}",
            "cashflows": cashflows,
        }

    # Base break-even thresholds (Eq. 16)
    base_ann_vnd = costs_out["Base"]["annualisedCostBn"] * 1e9
    vd_base = 25000000.0 / 208.0
    breakeven_idle_min = (base_ann_vnd * 60.0) / (visits_v * (vd_base + fuel_f * diesel_price))
    breakeven_clerical_vnd = base_ann_vnd / visits_v
    breakeven_clerical_min = breakeven_clerical_vnd / (50000.0 / 60.0)

    return {
        "crf": round(crf, 6),
        "visitsPerYear": visits_v,
        "costsByLevel": costs_out,
        "cases": cases_out,
        "breakeven": {
            "idleMinutesPerTruck": round(breakeven_idle_min, 2),
            "clericalVndPerContainer": round(breakeven_clerical_vnd, 2),
            "clericalMinutesPerContainer": round(breakeven_clerical_min, 2),
        },
    }


if __name__ == "__main__":
    v = verify_deterministic_des()
    print("Verification (Table 20):", v)
    cba = evaluate_ten_year_cba()
    for k, val in cba["cases"].items():
        print(f"CBA {k:11s}: NPV={val['npvBn']} bn VND, BCR={val['bcr']}, Payback={val['paybackYear']}")

//! When to publish: the reader-activity slots the Calendar suggests.

/// Views counted in one hour of one weekday, summed over a window.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HourlyViews {
    /// ISO weekday, 1 = Monday … 7 = Sunday.
    pub weekday: u8,
    /// 0–23, in the time zone the views were counted in (UTC for the Calendar).
    pub hour: u8,
    pub views: i64,
}

/// A suggested publishing slot and how much busier it is than a typical hour.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct BestSlot {
    pub weekday: u8,
    pub hour: u8,
    /// Percent above the mean of the hours readers were active in.
    pub lift_percent: i64,
}

/// Below this many views a ranking is noise, so no slot is suggested.
pub const MIN_VIEWS_FOR_SLOTS: i64 = 200;

/// The `limit` busiest hours, on distinct weekdays (two slots on one day
/// would compete for the same readers), busiest first. Hours no reader was
/// active in are left out of the mean, so quiet nights don't inflate the lift.
pub fn best_slots(histogram: &[HourlyViews], limit: usize) -> Vec<BestSlot> {
    let active: Vec<&HourlyViews> = histogram.iter().filter(|h| h.views > 0).collect();
    let total: i64 = active.iter().map(|h| h.views).sum();
    if total < MIN_VIEWS_FOR_SLOTS {
        return Vec::new();
    }
    let mean = total as f64 / active.len() as f64;

    let mut ranked = active;
    ranked.sort_by(|a, b| b.views.cmp(&a.views).then(a.weekday.cmp(&b.weekday)));
    let mut slots: Vec<BestSlot> = Vec::with_capacity(limit);
    for hour in ranked {
        if slots.len() == limit {
            break;
        }
        if slots.iter().any(|s| s.weekday == hour.weekday) {
            continue;
        }
        slots.push(BestSlot {
            weekday: hour.weekday,
            hour: hour.hour,
            lift_percent: ((hour.views as f64 / mean - 1.0) * 100.0).round() as i64,
        });
    }
    slots
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(weekday: u8, hour: u8, views: i64) -> HourlyViews {
        HourlyViews {
            weekday,
            hour,
            views,
        }
    }

    #[test]
    fn suggests_nothing_without_enough_views() {
        assert!(best_slots(&[at(2, 9, 40), at(4, 10, 30)], 2).is_empty());
    }

    #[test]
    fn ranks_the_busiest_hours_with_their_lift_over_the_mean() {
        let histogram = [at(2, 9, 200), at(4, 10, 150), at(1, 20, 50)];
        let slots = best_slots(&histogram, 2);
        // mean = 400 / 3
        assert_eq!(
            slots,
            vec![
                BestSlot {
                    weekday: 2,
                    hour: 9,
                    lift_percent: 50
                },
                BestSlot {
                    weekday: 4,
                    hour: 10,
                    lift_percent: 13
                },
            ]
        );
    }

    #[test]
    fn keeps_one_slot_per_weekday() {
        let histogram = [at(2, 9, 300), at(2, 10, 250), at(5, 8, 100)];
        let days: Vec<u8> = best_slots(&histogram, 2)
            .iter()
            .map(|s| s.weekday)
            .collect();
        assert_eq!(days, vec![2, 5]);
    }
}

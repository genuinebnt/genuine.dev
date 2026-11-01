//! Flattening the corpus onto a plane, for Discover's map.
//!
//! Principal component analysis: the two directions along which the pages
//! differ most become the axes. Linear on purpose: distances on the map stay
//! proportional to distances in embedding space along those axes, so two dots
//! far apart really are far apart. Non-linear layouts (t-SNE, UMAP) read better
//! at a glance but invent clusters a corpus of sixty pages doesn't have.

/// Power-iteration steps per component. The Gram matrix is tiny (pages ×
/// pages), so this costs nothing and converges well past what a map can show.
const ITERATIONS: usize = 200;

/// Each vector's position on the two leading principal components, scaled so
/// both coordinates fall in `0.0..=1.0`. One point per input, in input order.
///
/// Fewer than two vectors have no spread to project, so they land in the
/// centre.
pub fn project_to_plane(vectors: &[Vec<f32>]) -> Vec<(f64, f64)> {
    let count = vectors.len();
    if count < 2 {
        return vec![(0.5, 0.5); count];
    }
    let centred = centre(vectors);
    let mut gram = gram_matrix(&centred);
    let first = leading_eigenvector(&gram, 0);
    deflate(&mut gram, &first);
    let second = leading_eigenvector(&gram, 1);
    let xs = normalise(&first.vector, first.value);
    let ys = normalise(&second.vector, second.value);
    xs.into_iter().zip(ys).collect()
}

struct Eigen {
    value: f64,
    vector: Vec<f64>,
}

fn centre(vectors: &[Vec<f32>]) -> Vec<Vec<f64>> {
    let dims = vectors.iter().map(Vec::len).min().unwrap_or(0);
    let mut mean = vec![0.0; dims];
    for vector in vectors {
        for (sum, value) in mean.iter_mut().zip(vector) {
            *sum += f64::from(*value);
        }
    }
    let count = vectors.len() as f64;
    mean.iter_mut().for_each(|sum| *sum /= count);
    vectors
        .iter()
        .map(|vector| {
            vector
                .iter()
                .zip(&mean)
                .map(|(value, mean)| f64::from(*value) - mean)
                .collect()
        })
        .collect()
}

/// `X·Xᵀ`: pages × pages instead of dimensions × dimensions, which is what keeps
/// a 1024-dimensional PCA over a few dozen pages cheap. Its eigenvectors, scaled
/// by the square root of their eigenvalues, are the projected coordinates.
fn gram_matrix(rows: &[Vec<f64>]) -> Vec<Vec<f64>> {
    rows.iter()
        .map(|a| {
            rows.iter()
                .map(|b| a.iter().zip(b).map(|(x, y)| x * y).sum())
                .collect()
        })
        .collect()
}

fn leading_eigenvector(matrix: &[Vec<f64>], seed: usize) -> Eigen {
    let size = matrix.len();
    // A fixed, uneven start: deterministic output for the same corpus, and not
    // orthogonal to the answer the way a uniform vector can be.
    let mut vector: Vec<f64> = (0..size)
        .map(|i| 1.0 + ((i * 7 + seed * 13) % 11) as f64 / 11.0)
        .collect();
    let mut value = 0.0;
    for _ in 0..ITERATIONS {
        let next: Vec<f64> = matrix
            .iter()
            .map(|row| row.iter().zip(&vector).map(|(m, v)| m * v).sum())
            .collect();
        let norm = next.iter().map(|x| x * x).sum::<f64>().sqrt();
        if norm == 0.0 {
            return Eigen {
                value: 0.0,
                vector: vec![0.0; size],
            };
        }
        value = norm;
        vector = next.into_iter().map(|x| x / norm).collect();
    }
    Eigen { value, vector }
}

fn deflate(matrix: &mut [Vec<f64>], found: &Eigen) {
    for (i, row) in matrix.iter_mut().enumerate() {
        for (j, cell) in row.iter_mut().enumerate() {
            *cell -= found.value * found.vector[i] * found.vector[j];
        }
    }
}

fn normalise(vector: &[f64], value: f64) -> Vec<f64> {
    let scale = value.max(0.0).sqrt();
    let coordinates: Vec<f64> = vector.iter().map(|x| x * scale).collect();
    let low = coordinates.iter().copied().fold(f64::INFINITY, f64::min);
    let high = coordinates
        .iter()
        .copied()
        .fold(f64::NEG_INFINITY, f64::max);
    let span = high - low;
    if span <= f64::EPSILON {
        return vec![0.5; coordinates.len()];
    }
    coordinates.iter().map(|x| (x - low) / span).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn distance(a: (f64, f64), b: (f64, f64)) -> f64 {
        ((a.0 - b.0).powi(2) + (a.1 - b.1).powi(2)).sqrt()
    }

    #[test]
    fn near_vectors_land_nearer_than_far_ones() {
        let vectors = vec![
            vec![1.0, 0.0, 0.0, 0.0],
            vec![0.95, 0.05, 0.0, 0.0],
            vec![0.0, 0.0, 1.0, 0.0],
            vec![0.0, 0.0, 0.0, 1.0],
        ];
        let points = project_to_plane(&vectors);
        assert!(distance(points[0], points[1]) < distance(points[0], points[2]));
        assert!(distance(points[0], points[1]) < distance(points[0], points[3]));
    }

    #[test]
    fn coordinates_span_the_unit_square() {
        let vectors = vec![
            vec![1.0, 0.0, 0.0],
            vec![0.0, 1.0, 0.0],
            vec![0.0, 0.0, 1.0],
            vec![0.5, 0.5, 0.0],
        ];
        let points = project_to_plane(&vectors);
        for (x, y) in &points {
            assert!((0.0..=1.0).contains(x) && (0.0..=1.0).contains(y));
        }
        let xs: Vec<f64> = points.iter().map(|p| p.0).collect();
        assert!(xs.contains(&0.0) && xs.contains(&1.0));
    }

    #[test]
    fn identical_or_lone_vectors_sit_in_the_centre() {
        assert_eq!(project_to_plane(&[vec![1.0, 2.0]]), vec![(0.5, 0.5)]);
        assert_eq!(
            project_to_plane(&[vec![1.0, 2.0], vec![1.0, 2.0]]),
            vec![(0.5, 0.5), (0.5, 0.5)]
        );
    }
}

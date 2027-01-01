import json
import sys

import numpy as np
import scipy
from scipy import linalg, optimize, sparse, stats


cases = json.load(sys.stdin)
square = cases["square"]
least_squares = cases["leastSquares"]
rank_deficient = cases["rankDeficient"]
positive_definite = cases["positiveDefinite"]
sparse_case = cases["sparse"]
heat_case = cases["heat1d"]
milp_case = cases["milp"]
statistics_case = cases["statistics"]

square_matrix = np.asarray(square["matrix"], dtype=np.float64)
least_squares_matrix = np.asarray(least_squares["matrix"], dtype=np.float64)
rank_deficient_matrix = np.asarray(rank_deficient["matrix"], dtype=np.float64)
positive_definite_matrix = np.asarray(positive_definite["matrix"], dtype=np.float64)
sparse_matrix = np.asarray(sparse_case["matrix"], dtype=np.float64)

heat_state = np.asarray(heat_case["initial"], dtype=np.float64)
heat_trajectory = [heat_state.tolist()]
ratio = heat_case["diffusivity"] * heat_case["timeStep"] / heat_case["spacing"] ** 2
for _ in range(heat_case["steps"]):
    next_state = heat_state.copy()
    next_state[1:-1] = heat_state[1:-1] + ratio * (
        heat_state[:-2] - 2 * heat_state[1:-1] + heat_state[2:]
    )
    heat_state = next_state
    heat_trajectory.append(heat_state.tolist())

milp_result = optimize.milp(
    c=np.asarray(milp_case["objective"], dtype=np.float64),
    integrality=np.asarray(
        [1 if index in milp_case["integerIndices"] else 0
         for index in range(len(milp_case["objective"]))],
        dtype=np.int32,
    ),
    bounds=optimize.Bounds(milp_case["lower"], milp_case["upper"]),
    constraints=optimize.LinearConstraint(
        np.asarray(milp_case["constraints"], dtype=np.float64),
        -np.inf,
        milp_case["bounds"],
    ),
)
sparse_solution, sparse_status = sparse.linalg.cg(
    sparse.csr_matrix(sparse_matrix),
    np.asarray(sparse_case["rhs"], dtype=np.float64),
    rtol=1e-12,
    atol=0,
    maxiter=100,
)

statistical_sample = np.asarray(statistics_case["sample"], dtype=np.float64)
first_group = np.asarray(statistics_case["firstGroup"], dtype=np.float64)
second_group = np.asarray(statistics_case["secondGroup"], dtype=np.float64)
confidence = statistics_case["confidence"]
one_sample_test = stats.ttest_1samp(
    statistical_sample,
    popmean=statistics_case["hypothesizedMean"],
)
one_sample_critical = stats.t.ppf(
    (1 + confidence) / 2,
    statistical_sample.size - 1,
)
welch_test = stats.ttest_ind(first_group, second_group, equal_var=False)

result = {
    "metadata": {
        "python": sys.version.split()[0],
        "numpy": np.__version__,
        "scipy": scipy.__version__,
        "lapackDrivers": {
            "leastSquares": "gelsd",
            "svd": "gesdd",
        },
    },
    "square": {
        "determinant": float(linalg.det(square_matrix)),
        "inverse": linalg.inv(square_matrix).tolist(),
        "solution": linalg.solve(
            square_matrix,
            np.asarray(square["rhs"], dtype=np.float64),
            assume_a="gen",
        ).tolist(),
    },
    "leastSquares": {
        "solution": linalg.lstsq(
            least_squares_matrix,
            np.asarray(least_squares["rhs"], dtype=np.float64),
            lapack_driver="gelsd",
        )[0].tolist(),
        "singularValues": linalg.svd(
            least_squares_matrix,
            compute_uv=False,
            lapack_driver="gesdd",
        ).tolist(),
    },
    "rankDeficient": {
        "pseudoinverse": linalg.pinv(rank_deficient_matrix).tolist(),
        "singularValues": linalg.svd(
            rank_deficient_matrix,
            compute_uv=False,
            lapack_driver="gesdd",
        ).tolist(),
    },
    "positiveDefinite": {
        "cholesky": linalg.cholesky(positive_definite_matrix, lower=True).tolist(),
    },
    "sparse": {
        "solution": sparse_solution.tolist(),
        "status": int(sparse_status),
    },
    "heat1d": {
        "trajectory": heat_trajectory,
    },
    "milp": {
        "status": int(milp_result.status),
        "objective": float(milp_result.fun),
        "solution": milp_result.x.tolist(),
    },
    "statistics": {
        "descriptive": {
            "mean": float(np.mean(statistical_sample)),
            "median": float(np.median(statistical_sample)),
            "variance": float(np.var(statistical_sample, ddof=1)),
            "q1": float(np.quantile(statistical_sample, 0.25, method="linear")),
            "q3": float(np.quantile(statistical_sample, 0.75, method="linear")),
        },
        "oneSampleT": {
            "statistic": float(one_sample_test.statistic),
            "pValue": float(one_sample_test.pvalue),
            "confidenceInterval": [
                float(np.mean(statistical_sample) - one_sample_critical * stats.sem(statistical_sample)),
                float(np.mean(statistical_sample) + one_sample_critical * stats.sem(statistical_sample)),
            ],
        },
        "welchT": {
            "statistic": float(welch_test.statistic),
            "degreesOfFreedom": float(welch_test.df),
        },
        "normalQuantile975": float(stats.norm.ppf(0.975)),
        "binomial": stats.binom.pmf(
            np.arange(statistics_case["binomialTrials"] + 1),
            statistics_case["binomialTrials"],
            statistics_case["binomialProbability"],
        ).tolist(),
    },
}

print(json.dumps(result, allow_nan=False))

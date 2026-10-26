## Key ideas
- **Linear regression** $y = ax + b$ by least squares. The standard errors come from the residual scatter, $s^2 = \sum r_i^2/(n-2)$.
- **Linearise** non-linear models. Pendulum: plot $T^2$ against $l$, slope $a = 4\pi^2/g$, so $g = 4\pi^2/a$ with $\delta g = g\,\delta a/a$.
- **Power law** $y = cx^\alpha$: the slope of $\ln y$ against $\ln x$ is $\alpha$.
- A **direct nonlinear fit** (curve_fit) can give a slightly different value and uncertainty. Exam options often differ only by the method, so compare them all in the regression solver.
- **Error propagation** (independent): $\delta f = \sqrt{\sum (\partial f/\partial x_i\,\delta x_i)^2}$. The individual contributions $\delta f(x_i)$ show which measurement dominates.
- **Compatibility:** $z = |x - \bar x|/s$. Below 2 is compatible, 2–3 is "maybe", above 3 is not compatible.
- **Dimensional analysis:** natural scales are combinations of the parameters with the right unit (length: $L$, $v^2/g$; time: $L/v$, $\sqrt{L/g}$, $\sqrt{mL/F}$).

## Typical traps
- Report the uncertainty with 1–2 significant digits and round the value to match.
- A sample standard deviation uses $n-1$.

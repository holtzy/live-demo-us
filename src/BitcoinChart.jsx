import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";

const API_URL =
  "https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=14";

export default function BitcoinChart() {
  const svgRef = useRef(null);
  const wrapperRef = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  // Fetch data
  useEffect(() => {
    fetch(API_URL)
      .then((r) => {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      })
      .then((json) => {
        const prices = json.prices.map(([ts, price]) => ({
          date: new Date(ts),
          price,
        }));
        setData(prices);
      })
      .catch(() => setError(true));
  }, []);

  // Draw chart
  useEffect(() => {
    if (!data || !svgRef.current || !wrapperRef.current) return;

    const wrapper = wrapperRef.current;
    const width = wrapper.clientWidth;
    const height = 420;
    const margin = { top: 32, right: 24, bottom: 48, left: 72 };

    const svg = d3
      .select(svgRef.current)
      .attr("width", width)
      .attr("height", height);

    svg.selectAll("*").remove();

    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const g = svg
      .append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    // Scales
    const x = d3
      .scaleTime()
      .domain(d3.extent(data, (d) => d.date))
      .range([0, innerW]);

    const yExtent = d3.extent(data, (d) => d.price);
    const yPad = (yExtent[1] - yExtent[0]) * 0.1;
    const y = d3
      .scaleLinear()
      .domain([yExtent[0] - yPad, yExtent[1] + yPad])
      .range([innerH, 0]);

    // Grid lines
    g.append("g")
      .attr("class", "grid")
      .call(
        d3.axisLeft(y).ticks(5).tickSize(-innerW).tickFormat("")
      )
      .selectAll("line")
      .attr("stroke", "rgba(255,255,255,0.06)");
    g.select(".grid .domain").remove();

    // Gradient fill
    const gradientId = "btc-area-gradient";
    const defs = svg.append("defs");
    const gradient = defs
      .append("linearGradient")
      .attr("id", gradientId)
      .attr("x1", "0")
      .attr("y1", "0")
      .attr("x2", "0")
      .attr("y2", "1");
    gradient.append("stop").attr("offset", "0%").attr("stop-color", "#6366f1").attr("stop-opacity", 0.3);
    gradient.append("stop").attr("offset", "100%").attr("stop-color", "#6366f1").attr("stop-opacity", 0);

    // Area
    const area = d3
      .area()
      .x((d) => x(d.date))
      .y0(innerH)
      .y1((d) => y(d.price))
      .curve(d3.curveMonotoneX);

    g.append("path").datum(data).attr("d", area).attr("fill", `url(#${gradientId})`);

    // Line
    const line = d3
      .line()
      .x((d) => x(d.date))
      .y((d) => y(d.price))
      .curve(d3.curveMonotoneX);

    const path = g
      .append("path")
      .datum(data)
      .attr("d", line)
      .attr("fill", "none")
      .attr("stroke", "#6366f1")
      .attr("stroke-width", 2.5)
      .attr("stroke-linecap", "round");

    // Animate line draw
    const totalLen = path.node().getTotalLength();
    path
      .attr("stroke-dasharray", totalLen)
      .attr("stroke-dashoffset", totalLen)
      .transition()
      .duration(1500)
      .ease(d3.easeCubicOut)
      .attr("stroke-dashoffset", 0);

    // Axes
    const xAxis = g
      .append("g")
      .attr("transform", `translate(0,${innerH})`)
      .call(
        d3.axisBottom(x).ticks(7).tickFormat(d3.timeFormat("%b %d"))
      );
    xAxis.selectAll("text").attr("fill", "#8b8b9e").attr("font-size", "12px");
    xAxis.selectAll("line").attr("stroke", "rgba(255,255,255,0.1)");
    xAxis.select(".domain").attr("stroke", "rgba(255,255,255,0.1)");

    const yAxis = g.append("g").call(
      d3
        .axisLeft(y)
        .ticks(5)
        .tickFormat((d) => `$${d3.format(",.0f")(d)}`)
    );
    yAxis.selectAll("text").attr("fill", "#8b8b9e").attr("font-size", "12px");
    yAxis.selectAll("line").attr("stroke", "rgba(255,255,255,0.1)");
    yAxis.select(".domain").attr("stroke", "rgba(255,255,255,0.1)");

    // Tooltip
    const tooltip = d3
      .select(wrapper)
      .append("div")
      .style("position", "absolute")
      .style("pointer-events", "none")
      .style("background", "rgba(15,15,25,0.92)")
      .style("border", "1px solid rgba(99,102,241,0.3)")
      .style("border-radius", "8px")
      .style("padding", "8px 14px")
      .style("font-size", "13px")
      .style("color", "#e4e4ed")
      .style("opacity", 0)
      .style("transition", "opacity 0.15s");

    const dot = g
      .append("circle")
      .attr("r", 5)
      .attr("fill", "#6366f1")
      .attr("stroke", "#0a0a0f")
      .attr("stroke-width", 2)
      .style("opacity", 0);

    const bisect = d3.bisector((d) => d.date).left;

    svg.on("mousemove", (event) => {
      const [mx] = d3.pointer(event, g.node());
      const date = x.invert(mx);
      const idx = bisect(data, date, 1);
      const d0 = data[idx - 1];
      const d1 = data[idx];
      if (!d0 || !d1) return;
      const d = date - d0.date > d1.date - date ? d1 : d0;

      dot.attr("cx", x(d.date)).attr("cy", y(d.price)).style("opacity", 1);

      tooltip
        .html(
          `<strong>${d3.timeFormat("%b %d, %H:%M")(d.date)}</strong><br/>$${d3.format(",.0f")(d.price)}`
        )
        .style("opacity", 1)
        .style("left", `${x(d.date) + margin.left + 14}px`)
        .style("top", `${y(d.price) + margin.top - 20}px`);
    });

    svg.on("mouseleave", () => {
      dot.style("opacity", 0);
      tooltip.style("opacity", 0);
    });

    // Cleanup tooltip on unmount
    return () => tooltip.remove();
  }, [data]);

  const latest = data?.[data.length - 1];
  const first = data?.[0];
  const change = latest && first ? ((latest.price - first.price) / first.price) * 100 : 0;
  const isUp = change >= 0;

  return (
    <section className="chart-section">
      <div className="chart-container">
        <div className="chart-header">
          <div>
            <h2 className="chart-title">Bitcoin Price</h2>
            <p className="chart-subtitle">Last 14 days — USD</p>
          </div>
          {latest && (
            <div className="chart-price-info">
              <span className="chart-current-price">
                ${d3.format(",.0f")(latest.price)}
              </span>
              <span className={`chart-change ${isUp ? "up" : "down"}`}>
                {isUp ? "+" : ""}
                {change.toFixed(2)}%
              </span>
            </div>
          )}
        </div>

        <div className="chart-wrapper" ref={wrapperRef} style={{ position: "relative" }}>
          {error && (
            <p style={{ color: "#f87171", textAlign: "center", padding: "4rem 0" }}>
              Failed to load data. CoinGecko API may be rate-limited — try again shortly.
            </p>
          )}
          {!data && !error && (
            <p style={{ color: "#8b8b9e", textAlign: "center", padding: "4rem 0" }}>
              Loading…
            </p>
          )}
          <svg ref={svgRef} />
        </div>
      </div>
    </section>
  );
}

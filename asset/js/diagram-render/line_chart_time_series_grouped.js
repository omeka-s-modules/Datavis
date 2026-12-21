/**
 * This diagram type will consume a dataset in the following format:
 * [{label_1: "{YYYY-MM-DDTHH:MM:SS}", label_2: "{label}", value: {int}}]
 * It will also read the sample rate from the dataset data.
 */
Datavis.addDiagramType('line_chart_time_series_grouped', (div, dataset, datasetData, diagramData, blockData) => {

    // Set the dimensions and margins of the chart.
    let width = diagramData.width ? parseInt(diagramData.width) : 700;
    let height = diagramData.height ? parseInt(diagramData.height) : 700;
    const margin = {
        top: diagramData.margin_top ? parseInt(diagramData.margin_top) : 30,
        right: diagramData.margin_right ? parseInt(diagramData.margin_right) : 30,
        bottom: diagramData.margin_bottom ? parseInt(diagramData.margin_bottom) : 100,
        left: diagramData.margin_left ? parseInt(diagramData.margin_left) : 60
    };
    width = width - margin.left - margin.right;
    height = height - margin.top - margin.bottom;

    // Add the svg.
    div.style.maxWidth = `${width + margin.left + margin.right}px`
    const svg = d3.select(div)
        .append('svg')
            .attr('viewBox', `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
            .append('g')
                .attr('transform', `translate(${margin.left},${margin.top})`);

    // Group the dataset by label_2.
    const nestedDataset = d3.nest()
        .key(d => d.label_2)
        .entries(dataset);

    // Set the color palette.
    const keys = nestedDataset.map(d => d.key);
    const color = d3.scaleOrdinal(d3.schemeCategory10);

    dataset.map(d => {
        // Set the Date object needed by d3.
        d.datetime = Datavis.parseISOString(d.label_1);
        // Format the label according to sample rate.
        let options;
        switch (datasetData.sample_rate) {
            case '10_years':
            case '5_years':
            case '1_year':
                options = {year: 'numeric'};
                break;
            case '6_months':
            case '1_month':
                options = {year: 'numeric', month: 'long'};
                break;
            case '7_days':
            case '1_day':
                options = {year: 'numeric', month: 'long', day: 'numeric'};
                break;
            case '1_hour':
                options = {year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit'};
                break;
            case '1_minute':
                options = {year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'};
                break;
            case '1_second':
            default:
                options = {year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit'}
        }
        d.label = Datavis.formatDateTime(d.datetime, options);
        return d;
    });

    // Set the x and y scales.
    const x = d3.scaleTime()
        .range([0, width])
        .domain(d3.extent(dataset, d => d.datetime));
    const y = d3.scaleLinear()
        .range([height, 0])
        .domain([0, d3.max(dataset, d => d.value)]);

    // Add the X axis.
    const xGroup = svg.append('g')
        .attr('transform', `translate(0, ${height})`)
        .style('font-size', '14px')
        .call(d3.axisBottom(x));
    // Adjust the label position.
    const labels = xGroup.selectAll('text')
        .data(dataset)
        .attr('transform', 'translate(-10,0)rotate(-45)')
        .style('text-anchor', 'end');

    // Add the Y axis.
    const yGroup = svg.append('g')
        .style('font-size', '14px')
        .call(d3.axisLeft(y));

    // Set the curve type. Note that we limit the curve types to those where
    // the curve intersects all points on the chart.
    // @see https://github.com/d3/d3-shape#curves
    let curveType;
    switch (diagramData.line_type) {
        case 'monotonex':
            curveType = d3.curveMonotoneX;
            break;
        case 'natural':
            curveType = d3.curveNatural;
            break;
        case 'step':
            curveType = d3.curveStep;
            break;
        case 'stepafter':
            curveType = d3.curveStepAfter;
            break;
        case 'stepbefore':
            curveType = d3.curveStepBefore;
            break;
        case 'linear':
        default:
            curveType = d3.curveLinear;
    }

    if ('points' !== diagramData.plot_type) {
        // Add the line.
        svg.selectAll('.line')
            .data(nestedDataset)
            .enter()
            .append('path')
                .attr('fill', 'none')
                .attr('stroke', d => color(d.key))
                .attr('stroke-width', 1.5)
                .attr('d', d => d3.line()
                    .x(d => x(d.datetime))
                    .y(d => y(d.value))
                    .curve(curveType)(d.values)
                );
    }

    if ('line' !== diagramData.plot_type) {
        // Add the dots.
        svg.append('g')
            .selectAll('dot')
            .data(dataset)
            .enter()
            .append('circle')
                .attr('cx', d => x(d.datetime))
                .attr('cy', d => y(d.value))
                .attr('r', 3)
                .attr('fill', d => color(d.label_2));
    }

    // Add the tooltip div.
    const tooltip = d3.select(div)
        .append('div')
        .attr('class', 'tooltip');

    // Add the overlay rectangle that enables mouse position.
    const bisect = d3.bisector(d => d.datetime).left;
    svg.append('rect')
        .attr('width', width)
        .attr('height', height)
        .style('fill', 'none')
        .style('pointer-events', 'all')
        .style('cursor', 'crosshair')
        .on('mouseover', () => {
            tooltip.style('display', 'none')
        })
        .on('mousemove', (e) => {
            div.querySelectorAll('g.cursor').forEach(cursor => cursor.remove());

            // Add the cursors that snap to the lines.
            const x0 = x.invert(Math.round(d3.pointer(e)[0]));
            // Build the tooltip from elements and text, so a label is never
            // read as markup.
            const tooltipLabel = document.createElement('span');
            const tooltipTable = document.createElement('table');
            nestedDataset.forEach(d => {
                const thisDataset = d.values[bisect(d.values, x0, 0)];
                const cursor = svg.append('g')
                    .attr('class', 'cursor')
                    .append('circle')
                        .attr('stroke', 'black')
                        .attr('r', 8)
                        .style('fill', 'none')
                        .style('display', 'inline-block')
                        .attr('cx', x(thisDataset.datetime))
                        .attr('cy', y(thisDataset.value));
                tooltipLabel.textContent = thisDataset.label;
                const tr = tooltipTable.insertRow();
                const labelTd = tr.insertCell();
                labelTd.style.color = color(d.key);
                labelTd.textContent = thisDataset.label_2;
                const valueTd = tr.insertCell();
                valueTd.textContent = Number(thisDataset.value).toLocaleString();
            });
            tooltip.style('display', 'inline-block')
                .style('left', `${e.pageX + 2}px`)
                .style('top', `${e.pageY + 2}px`);
            tooltip.node().replaceChildren(tooltipLabel, tooltipTable);
        })
        .on('mouseout', () => {
            tooltip.style('display', 'none')
        });
});

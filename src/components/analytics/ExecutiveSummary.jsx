import { Card, Tag, NoticeBox, Box } from '@dhis2/ui'
import PropTypes from 'prop-types'
import React, { useEffect, useState } from 'react'
import {
    RadarChart,
    PolarGrid,
    PolarAngleAxis,
    PolarRadiusAxis,
    Radar,
    Tooltip,
    ResponsiveContainer,
} from 'recharts'
import './ExecutiveSummary.css'

// === Data Element UIDs ===
const DATA_ELEMENTS = [
    'CwCO0onUS3i', // Seats
    'USYxhF6H5FR', // Textbooks
    'ya5SyA5hej4', // Classrooms
    'I13NTyLrHBm', // Toilets (teachers)
    'QXcKg7GSr4e', // Toilets (boys)
    'OGmIo4kFUYr', // Toilets (girls)
    'I6aqhOJ2rDV', // Female students
    'cHMygNmoXlN', // Male students
    'GeTJ7TuFmKX', // Female teachers
    'L5oQRCt1xPF', // Male teachers
]

export default function ExecutiveSummary({ school, inspectionData }) {
    const [metrics, setMetrics] = useState(null)
    const [ratios, setRatios] = useState([])

    // === Parse inspection data passed from parent ===
    useEffect(() => {
        if (!inspectionData?.row) {
            return
        }

        const headers = inspectionData.headers
        const row = inspectionData.row
        const values = {}

        headers.forEach((key, idx) => {
            if (DATA_ELEMENTS.includes(key)) {
                values[key] = Number(row[idx]) || 0
            }
        })

        const femaleStudents = values['I6aqhOJ2rDV'] || 0
        const maleStudents = values['cHMygNmoXlN'] || 0
        const femaleTeachers = values['GeTJ7TuFmKX'] || 0
        const maleTeachers = values['L5oQRCt1xPF'] || 0

        const computed = {
            learners: femaleStudents + maleStudents,
            teachers: femaleTeachers + maleTeachers,
            classrooms: values['ya5SyA5hej4'] || 0,
            toilets:
                (values['I13NTyLrHBm'] || 0) +
                (values['QXcKg7GSr4e'] || 0) +
                (values['OGmIo4kFUYr'] || 0),
            seats: values['CwCO0onUS3i'] || 0,
            textbooks: values['USYxhF6H5FR'] || 0,
            date: (row[2] || '').split(' ')[0],
        }

        setMetrics(computed)

        const newRatios = [
            {
                name: 'Seat to Learner',
                value: computed.seats / computed.learners,
                standard: 1,
                direction: '≥',
            },
            {
                name: 'Textbook to Learner',
                value: computed.textbooks / computed.learners,
                standard: 1,
                direction: '≥',
            },
            {
                name: 'Learner to Classroom',
                value: computed.learners / computed.classrooms,
                standard: 53,
                direction: '≤',
            },
            {
                name: 'Learner to Teacher',
                value: computed.learners / computed.teachers,
                standard: 45,
                direction: '≤',
            },
            {
                name: 'Learner to Toilet',
                value: computed.learners / computed.toilets,
                standard: 25,
                direction: '≤',
            },
        ]
        setRatios(newRatios)
    }, [inspectionData])

    // === Handle empty state ===
    if (!school) {
        return <NoticeBox>Select a school to view analytics.</NoticeBox>
    }
    if (!inspectionData?.row) {
        return (
            <NoticeBox>
                No completed inspection found for this school.
            </NoticeBox>
        )
    }
    if (!metrics) {
        return <NoticeBox>Processing data...</NoticeBox>
    }

    // === Calculate overall metrics ===
    const standardsMet = ratios.filter(
        (r) =>
            (r.direction === '≥' && r.value >= r.standard) ||
            (r.direction === '≤' && r.value <= r.standard)
    ).length

    // === Prepare radar chart data ===
    const chartData = ratios.map((r) => {
        let percent = 0
        if (r.direction === '≥') {
            percent = (r.value / r.standard) * 100
        } else if (r.value !== 0) {
            percent = (r.standard / r.value) * 100
        }

        if (!isFinite(percent) || isNaN(percent)) {
            percent = 0
        }
        percent = Math.max(0, Math.min(100, percent))

        return { indicator: r.name, value: percent }
    })

    // === Key Findings helper ===
    const interpretFinding = (r) => {
        const met =
            (r.direction === '≥' && r.value >= r.standard) ||
            (r.direction === '≤' && r.value <= r.standard)

        let percent = 0
        if (r.direction === '≥') {
            percent = (r.value / r.standard) * 100
        } else if (r.value !== 0) {
            percent = (r.standard / r.value) * 100
        }

        if (!isFinite(percent) || isNaN(percent)) {
            percent = 0
        }
        percent = Math.max(0, Math.min(999, percent))

        return {
            met,
            percent: percent.toFixed(1),
            text: met
                ? `${r.name} meets the standard (${percent.toFixed(1)}%)`
                : `${r.name} below standard (${percent.toFixed(1)}%)`,
        }
    }

    const findings = ratios.map((r) => interpretFinding(r))

    // === UI ===
    return (
        <Box className="executive-summary">
            {/* Header */}
            <Card className="school-header-card">
                <Box
                    className="school-header"
                    display="flex"
                    justifyContent="space-between"
                    alignItems="center"
                >
                    <div>
                        <h3>{school.name}</h3>
                        <p>Latest completed inspection — {metrics.date}</p>
                    </div>
                    <Tag neutral>{standardsMet}/5 Standards Met</Tag>
                </Box>
            </Card>

            {/* Summary Cards (3 per row) */}
            <Box className="summary-grid" display="grid">
                <Card className="summary-card">
                    <h2>{metrics.learners}</h2>
                    <p>Total Learners</p>
                </Card>
                <Card className="summary-card">
                    <h2>{metrics.teachers}</h2>
                    <p>Total Teachers</p>
                </Card>
                <Card className="summary-card">
                    <h2>{metrics.classrooms}</h2>
                    <p>Classrooms</p>
                </Card>
                <Card className="summary-card">
                    <h2>{metrics.toilets}</h2>
                    <p>Total Toilets</p>
                </Card>
                <Card className="summary-card">
                    <h2>{metrics.textbooks}</h2>
                    <p>Textbooks</p>
                </Card>
                <Card className="summary-card">
                    <h2>{metrics.seats}</h2>
                    <p>Seats</p>
                </Card>
            </Box>

            {/* Chart + Findings */}
            <Box className="chart-and-findings" display="flex" gap="1rem">
                <Card className="chart-card">
                    <h4>Performance Overview</h4>
                    <ResponsiveContainer width="100%" height={300}>
                        <RadarChart outerRadius="70%" data={chartData}>
                            <PolarGrid />
                            <PolarAngleAxis dataKey="indicator" />
                            <PolarRadiusAxis angle={30} domain={[0, 100]} />
                            <Radar
                                name="Performance"
                                dataKey="value"
                                stroke="#2563eb"
                                fill="#2563eb"
                                fillOpacity={0.5}
                            />
                            <Tooltip />
                        </RadarChart>
                    </ResponsiveContainer>
                </Card>

                {/* === Key Findings Section === */}
                <Card
                    className="findings-card"
                    style={{ marginTop: '1rem', padding: '1rem' }}
                >
                    <h4>Key Findings</h4>
                    <ul style={{ listStyle: 'none', padding: 0 }}>
                        {findings.map((f, idx) => (
                            <li key={idx} style={{ marginBottom: '0.5rem' }}>
                                <span
                                    style={{
                                        color: f.met ? 'green' : '#eab308',
                                    }}
                                >
                                    {f.text}
                                </span>
                            </li>
                        ))}
                    </ul>
                </Card>
            </Box>
        </Box>
    )
}

ExecutiveSummary.propTypes = {
    inspectionData: PropTypes.shape({
        headers: PropTypes.array,
        row: PropTypes.array,
    }),
    school: PropTypes.shape({
        id: PropTypes.string,
        name: PropTypes.string,
    }),
}

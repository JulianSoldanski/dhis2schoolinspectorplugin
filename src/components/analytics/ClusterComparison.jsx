// src/components/ClusterComparison.jsx
import { useDataQuery } from '@dhis2/app-runtime'
import {
    Card,
    NoticeBox,
    CircularLoader,
    Tag,
    Box,
    DataTable,
    DataTableHead,
    DataTableBody,
    DataTableRow,
    DataTableCell,
} from '@dhis2/ui'
import PropTypes from 'prop-types'
import React, { useEffect, useState } from 'react'
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
} from 'recharts'
import './ClusterComparison.css'

// --- DHIS2 config ---
const PROGRAM_UID = 'UxK2o06ScIe'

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

const safeDivide = (a, b) => (b === 0 ? 0 : a / b)

// 1) Query to get school + its cluster (parent + children)
const clusterMetaQuery = {
    school: {
        resource: 'organisationUnits',
        id: ({ schoolId }) => schoolId,
        params: {
            fields: 'id,name,parent[id,name,children[id,name]]',
        },
    },
}

// 2) Query to get aggregated event data for all schools in the cluster
const clusterAnalyticsQuery = {
    analytics: {
        resource: `analytics/events/query/${PROGRAM_UID}`,
        params: ({ ouDimension }) => ({
            startDate: '2020-01-01',
            endDate: '2025-12-31',
            eventStatus: 'COMPLETED',
            skipPaging: true,
            skipMeta: true,
            dimension: [`ou:${ouDimension}`, ...DATA_ELEMENTS],
        }),
    },
}

export default function ClusterComparison({ school }) {
    const [clusterSchools, setClusterSchools] = useState([]) // [{id,name}]
    const [rows, setRows] = useState([]) // processed metrics per school
    const [summary, setSummary] = useState(null) // rank & averages

    const {
        data: metaData,
        loading: metaLoading,
        error: metaError,
        refetch: refetchMeta,
    } = useDataQuery(clusterMetaQuery, { lazy: true })

    const {
        data: analyticsData,
        loading: analyticsLoading,
        error: analyticsError,
        refetch: refetchAnalytics,
    } = useDataQuery(clusterAnalyticsQuery, { lazy: true })

    // --- When school changes, load its orgUnit + parent/children ---
    useEffect(() => {
        if (school?.id) {
            setClusterSchools([])
            setRows([])
            setSummary(null)
            refetchMeta({ schoolId: school.id })
        }
    }, [school, refetchMeta])

    // --- When orgUnit meta is loaded, fetch analytics for all cluster schools ---
    useEffect(() => {
        if (!metaData?.school?.parent?.children) {
            return
        }

        const children = metaData.school.parent.children || []
        if (!children.length) {
            return
        }

        setClusterSchools(children)

        const ouIds = children.map((c) => c.id).join(';')
        refetchAnalytics({ ouDimension: ouIds })
    }, [metaData, refetchAnalytics])

    // --- Process analytics into per-school metrics & ranking ---
    useEffect(() => {
        if (!analyticsData?.analytics?.rows?.length || !clusterSchools.length) {
            return
        }

        const headers = analyticsData.analytics.headers.map((h) => h.name)
        const ouIdx = headers.indexOf('ou')

        const metricsByOu = {}

        analyticsData.analytics.rows.forEach((row) => {
            const ouId = row[ouIdx]
            if (!metricsByOu[ouId]) {
                metricsByOu[ouId] = {
                    seats: 0,
                    textbooks: 0,
                    classrooms: 0,
                    toilets: 0,
                    femaleStudents: 0,
                    maleStudents: 0,
                    femaleTeachers: 0,
                    maleTeachers: 0,
                }
            }
            headers.forEach((h, idx) => {
                const val = Number(row[idx]) || 0
                if (!DATA_ELEMENTS.includes(h)) {
                    return
                }
                if (h === 'CwCO0onUS3i') {
                    metricsByOu[ouId].seats += val
                }
                if (h === 'USYxhF6H5FR') {
                    metricsByOu[ouId].textbooks += val
                }
                if (h === 'ya5SyA5hej4') {
                    metricsByOu[ouId].classrooms += val
                }
                if (['I13NTyLrHBm', 'QXcKg7GSr4e', 'OGmIo4kFUYr'].includes(h)) {
                    metricsByOu[ouId].toilets += val
                }
                if (h === 'I6aqhOJ2rDV') {
                    metricsByOu[ouId].femaleStudents += val
                }
                if (h === 'cHMygNmoXlN') {
                    metricsByOu[ouId].maleStudents += val
                }
                if (h === 'GeTJ7TuFmKX') {
                    metricsByOu[ouId].femaleTeachers += val
                }
                if (h === 'L5oQRCt1xPF') {
                    metricsByOu[ouId].maleTeachers += val
                }
            })
        })

        // Build per-school rows
        const schoolRows = clusterSchools.map((s) => {
            const m = metricsByOu[s.id] || {
                seats: 0,
                textbooks: 0,
                classrooms: 0,
                toilets: 0,
                femaleStudents: 0,
                maleStudents: 0,
                femaleTeachers: 0,
                maleTeachers: 0,
            }

            const learners = m.femaleStudents + m.maleStudents
            const teachers = m.femaleTeachers + m.maleTeachers

            const ltRatio = safeDivide(learners, teachers) // Learners per Teacher
            const lcRatio = safeDivide(learners, m.classrooms) // Learners per Classroom

            // Standards like in StandardsCompliance
            const seatPerLearner = safeDivide(m.seats, learners)
            const textbookPerLearner = safeDivide(m.textbooks, learners)
            const learnerPerToilet = safeDivide(learners, m.toilets)

            let standardsMet = 0
            if (seatPerLearner >= 1) {
                standardsMet++
            }
            if (textbookPerLearner >= 1) {
                standardsMet++
            }
            if (lcRatio <= 53 && lcRatio > 0) {
                standardsMet++
            }
            if (ltRatio <= 45 && ltRatio > 0) {
                standardsMet++
            }
            if (learnerPerToilet <= 25 && learnerPerToilet > 0) {
                standardsMet++
            }

            return {
                id: s.id,
                name: s.name,
                learners,
                teachers,
                ltRatio,
                lcRatio,
                standardsMet,
            }
        })

        // Rank by standardsMet (desc), then ltRatio (asc)
        const ranked = [...schoolRows].sort((a, b) => {
            if (b.standardsMet !== a.standardsMet) {
                return b.standardsMet - a.standardsMet
            }
            return a.ltRatio - b.ltRatio
        })

        const rankOfCurrent =
            school && ranked.findIndex((r) => r.id === school.id) >= 0
                ? ranked.findIndex((r) => r.id === school.id) + 1
                : null

        // Averages
        const avgLt =
            ranked.reduce(
                (sum, r) => sum + (isFinite(r.ltRatio) ? r.ltRatio : 0),
                0
            ) / (ranked.length || 1)
        const avgLc =
            ranked.reduce(
                (sum, r) => sum + (isFinite(r.lcRatio) ? r.lcRatio : 0),
                0
            ) / (ranked.length || 1)

        setRows(ranked)
        setSummary({
            rankOfCurrent,
            clusterSize: ranked.length,
            learnerTeacher:
                ranked.find((r) => r.id === school.id)?.ltRatio || 0,
            learnerTeacherAvg: avgLt,
            learnerClassroom:
                ranked.find((r) => r.id === school.id)?.lcRatio || 0,
            learnerClassroomAvg: avgLc,
        })
    }, [analyticsData, clusterSchools, school])

    // --- UI states ---
    if (!school) {
        return (
            <NoticeBox>Select a school to view cluster comparison.</NoticeBox>
        )
    }
    if (metaLoading || analyticsLoading) {
        return <CircularLoader small />
    }
    if (metaError) {
        return <NoticeBox error>{metaError.message}</NoticeBox>
    }
    if (analyticsError) {
        return <NoticeBox error>{analyticsError.message}</NoticeBox>
    }
    if (!clusterSchools.length) {
        return <NoticeBox>No cluster schools found for this school.</NoticeBox>
    }
    if (!rows.length) {
        return (
            <NoticeBox>No inspection data found for cluster schools.</NoticeBox>
        )
    }

    // Chart data: split current vs others to color bars
    const chartData = rows.map((r) => ({
        name: r.name,
        other: r.id === school.id ? 0 : r.standardsMet,
        current: r.id === school.id ? r.standardsMet : 0,
    }))

    return (
        <Box className="cluster-wrapper">
            {/* Header */}
            <Box className="cluster-header">
                <h3>{school.name} — Cluster Comparison</h3>
                <Tag neutral>{rows.length} schools in cluster</Tag>
            </Box>

            {/* Top summary cards */}
            {summary && (
                <Box className="cluster-summary-grid">
                    {/* Rank card */}
                    <Card className="cluster-summary-card">
                        <p className="summary-title">
                            Cluster Performance Ranking
                        </p>
                        <p className="summary-big">
                            {summary.rankOfCurrent
                                ? `#${summary.rankOfCurrent}`
                                : 'N/A'}
                        </p>
                        <p className="summary-sub">
                            Cluster Rank (of {summary.clusterSize})
                        </p>
                    </Card>

                    {/* LT ratio card */}
                    <Card className="cluster-summary-card">
                        <p className="summary-title">Learner–Teacher Ratio</p>
                        <p className="summary-big">
                            {summary.learnerTeacher
                                ? summary.learnerTeacher.toFixed(1)
                                : '—'}
                        </p>
                        <p className="summary-sub">
                            vs {summary.learnerTeacherAvg.toFixed(1)} avg
                        </p>
                    </Card>

                    {/* LC ratio card */}
                    <Card className="cluster-summary-card">
                        <p className="summary-title">Learner–Classroom Ratio</p>
                        <p className="summary-big">
                            {summary.learnerClassroom
                                ? summary.learnerClassroom.toFixed(1)
                                : '—'}
                        </p>
                        <p className="summary-sub">
                            vs {summary.learnerClassroomAvg.toFixed(1)} avg
                        </p>
                    </Card>
                </Box>
            )}

            {/* Bar chart */}
            <Card className="cluster-chart-card">
                <p className="card-title">Cluster Performance Ranking</p>
                <p className="card-subtitle">
                    How {school.name} compares to other schools in this cluster
                </p>
                <ResponsiveContainer width="100%" height={320}>
                    <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis
                            dataKey="name"
                            angle={-35}
                            textAnchor="end"
                            height={80}
                        />
                        <YAxis allowDecimals={false} />
                        <Tooltip />
                        <Legend />
                        <Bar
                            dataKey="other"
                            name="Standards Met"
                            fill="#2563eb"
                        />
                        <Bar
                            dataKey="current"
                            name="Current School"
                            fill="#22c55e"
                        />
                    </BarChart>
                </ResponsiveContainer>
            </Card>

            {/* Detailed table */}
            <Card className="cluster-table-card">
                <p className="card-title">Detailed School Comparison</p>
                <DataTable>
                    <DataTableHead>
                        <DataTableRow>
                            <DataTableCell>School</DataTableCell>
                            <DataTableCell>Learners</DataTableCell>
                            <DataTableCell>Teachers</DataTableCell>
                            <DataTableCell>L:T Ratio</DataTableCell>
                            <DataTableCell>Standards Met</DataTableCell>
                        </DataTableRow>
                    </DataTableHead>
                    <DataTableBody>
                        {rows.map((r) => {
                            const isCurrent = r.id === school.id
                            return (
                                <DataTableRow
                                    key={r.id}
                                    className={
                                        isCurrent
                                            ? 'cluster-row current-row'
                                            : 'cluster-row'
                                    }
                                >
                                    <DataTableCell>
                                        {r.name}{' '}
                                        {isCurrent && (
                                            <Tag positive small>
                                                Current
                                            </Tag>
                                        )}
                                    </DataTableCell>
                                    <DataTableCell>{r.learners}</DataTableCell>
                                    <DataTableCell>{r.teachers}</DataTableCell>
                                    <DataTableCell>
                                        {isFinite(r.ltRatio)
                                            ? r.ltRatio.toFixed(1)
                                            : '—'}
                                    </DataTableCell>
                                    <DataTableCell>
                                        {r.standardsMet}/5
                                    </DataTableCell>
                                </DataTableRow>
                            )
                        })}
                    </DataTableBody>
                </DataTable>
            </Card>
        </Box>
    )
}

ClusterComparison.propTypes = {
    school: PropTypes.shape({
        id: PropTypes.string.isRequired,
        name: PropTypes.string.isRequired,
    }),
}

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
import React, { useEffect, useState, useMemo } from 'react'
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
import { INSPECTION_PROGRAM_UID } from '../../api/constants/dataElements.js'
import {
    inspectionProgramMetadataQuery,
    resolveProgramStageId,
} from '../../api/tracker.js'
import './ClusterComparison.css'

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

// 2) Query to get event data for all schools in the cluster using Tracker API
// We query all events for the program/stage, then filter by cluster school IDs in processing
// This is more reliable than querying by parent orgUnit, which may not include children
const clusterAnalyticsQuery = {
    analytics: {
        resource: 'tracker/events',
        params: ({ inspectionStageId }) => ({
            program: INSPECTION_PROGRAM_UID,
            programStage: inspectionStageId,
            status: 'COMPLETED',
            order: 'occurredAt:desc',
            fields: 'event,orgUnit,programStage,occurredAt,dataValues[dataElement,value]',
            skipPaging: true,
        }),
    },
}

export default function ClusterComparison({ school }) {
    const [clusterSchools, setClusterSchools] = useState([]) // [{id,name}]
    const [rows, setRows] = useState([]) // processed metrics per school
    const [summary, setSummary] = useState(null) // rank & averages

    // Get program metadata to resolve inspection stage ID
    const { data: metadataData } = useDataQuery(inspectionProgramMetadataQuery)
    const programMetadata = metadataData?.program

    const inspectionStageId = useMemo(
        () => resolveProgramStageId(programMetadata, 'inspectionFindings'),
        [programMetadata]
    )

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
        if (!metaData?.school?.parent || !inspectionStageId) {
            return
        }

        const children = metaData.school.parent.children || []
        if (!children.length) {
            return
        }

        setClusterSchools(children)

        // Query all events for the program/stage, then filter by cluster school IDs
        // The Tracker API doesn't reliably include children when querying by parent orgUnit
        refetchAnalytics({ inspectionStageId })
    }, [metaData, inspectionStageId, refetchAnalytics])

    // --- Process analytics into per-school metrics & ranking ---
    useEffect(() => {
        const events = analyticsData?.analytics?.events || []
        if (!events.length || !clusterSchools.length) {
            return
        }

        // Get list of school IDs in the cluster
        const clusterSchoolIds = new Set(clusterSchools.map((s) => s.id))

        // Filter events to only include those from schools in the cluster
        const clusterEvents = events.filter((event) =>
            clusterSchoolIds.has(event.orgUnit)
        )

        const metricsByOu = {}

        // Group events by orgUnit and get latest event for each school
        const latestEventsByOu = {}
        clusterEvents.forEach((event) => {
            const ouId = event.orgUnit
            if (!clusterSchoolIds.has(ouId)) {
                return // Skip if not in cluster
            }
            if (!latestEventsByOu[ouId]) {
                latestEventsByOu[ouId] = event
            } else {
                const existingDate = new Date(latestEventsByOu[ouId].occurredAt)
                const currentDate = new Date(event.occurredAt)
                if (currentDate > existingDate) {
                    latestEventsByOu[ouId] = event
                }
            }
        })

        // Extract metrics from latest events
        Object.entries(latestEventsByOu).forEach(([ouId, event]) => {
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

            if (event.dataValues) {
                event.dataValues.forEach((dv) => {
                    if (!dv.dataElement || dv.value === undefined) {
                        return
                    }
                    const val = Number(dv.value) || 0
                    const deId = dv.dataElement

                    if (deId === 'CwCO0onUS3i') {
                        metricsByOu[ouId].seats = val
                    } else if (deId === 'USYxhF6H5FR') {
                        metricsByOu[ouId].textbooks = val
                    } else if (deId === 'ya5SyA5hej4') {
                        metricsByOu[ouId].classrooms = val
                    } else if (
                        ['I13NTyLrHBm', 'QXcKg7GSr4e', 'OGmIo4kFUYr'].includes(
                            deId
                        )
                    ) {
                        metricsByOu[ouId].toilets += val
                    } else if (deId === 'I6aqhOJ2rDV') {
                        metricsByOu[ouId].femaleStudents = val
                    } else if (deId === 'cHMygNmoXlN') {
                        metricsByOu[ouId].maleStudents = val
                    } else if (deId === 'GeTJ7TuFmKX') {
                        metricsByOu[ouId].femaleTeachers = val
                    } else if (deId === 'L5oQRCt1xPF') {
                        metricsByOu[ouId].maleTeachers = val
                    }
                })
            }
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
        return (
            <NoticeBox error>
                Unable to load school information. Please refresh the page or
                contact your administrator if the problem persists.
            </NoticeBox>
        )
    }
    if (analyticsError) {
        return (
            <NoticeBox error>
                Unable to load inspection data. Please refresh the page or
                contact your administrator if the problem persists.
            </NoticeBox>
        )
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

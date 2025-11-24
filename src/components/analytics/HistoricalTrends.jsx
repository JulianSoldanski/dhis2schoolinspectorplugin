import { useDataQuery } from '@dhis2/app-runtime'
import { Card, NoticeBox, CircularLoader, Tag, Box } from '@dhis2/ui'
import PropTypes from 'prop-types'
import React, { useEffect, useState, useMemo } from 'react'
import {
    LineChart,
    Line,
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
import './HistoricalTrends.css'

const safeDivide = (a, b) => (b === 0 ? 0 : a / b)

const query = {
    history: {
        resource: 'tracker/events',
        params: ({ orgUnitId, inspectionStageId }) => ({
            program: INSPECTION_PROGRAM_UID,
            programStage: inspectionStageId,
            orgUnit: orgUnitId,
            status: 'COMPLETED',
            order: 'occurredAt:desc',
            fields: 'event,orgUnit,programStage,occurredAt,dataValues[dataElement,value]',
            skipPaging: true,
        }),
    },
}

export default function HistoricalTrends({ school }) {
    const [trendData, setTrendData] = useState([])
    const [growthStats, setGrowthStats] = useState(null)

    // Get program metadata to resolve inspection stage ID
    const { data: metadataData } = useDataQuery(inspectionProgramMetadataQuery)
    const programMetadata = metadataData?.program

    const inspectionStageId = useMemo(
        () => resolveProgramStageId(programMetadata, 'inspectionFindings'),
        [programMetadata]
    )

    const { data, loading, error, refetch } = useDataQuery(query, {
        lazy: true,
    })

    useEffect(() => {
        if (school?.id && inspectionStageId) {
            refetch({ orgUnitId: school.id, inspectionStageId })
        }
    }, [school, inspectionStageId, refetch])

    useEffect(() => {
        const events = data?.history?.events || []
        if (!events.length) {
            return
        }

        // --- 1. Keep only the latest inspection for each date ---
        const dateMap = {}

        for (const event of events) {
            // Extract date from occurredAt
            const occurredAt = event.occurredAt
                ? new Date(event.occurredAt)
                : new Date(0)
            const date = occurredAt.toISOString().split('T')[0]

            // Convert dataValues array to object
            const v = {}
            if (event.dataValues) {
                event.dataValues.forEach((dv) => {
                    if (dv.dataElement && dv.value !== undefined) {
                        v[dv.dataElement] = Number(dv.value) || 0
                    }
                })
            }

            // if not stored yet, or if this one is newer than existing one for same date
            if (
                !dateMap[date] ||
                occurredAt > new Date(dateMap[date].lastUpdated)
            ) {
                dateMap[date] = {
                    learners: (v['I6aqhOJ2rDV'] || 0) + (v['cHMygNmoXlN'] || 0),
                    teachers: (v['GeTJ7TuFmKX'] || 0) + (v['L5oQRCt1xPF'] || 0),
                    classrooms: v['ya5SyA5hej4'] || 0,
                    seats: v['CwCO0onUS3i'] || 0,
                    lastUpdated: occurredAt,
                }
            }
        }

        // --- 2. Convert to sorted array by date ---
        const processed = Object.entries(dateMap)
            .map(([date, v]) => ({
                date,
                learners: v.learners,
                teachers: v.teachers,
                classrooms: v.classrooms,
                seats: v.seats,
                'Learner-Classroom Ratio': safeDivide(v.learners, v.classrooms),
                'Learner-Teacher Ratio': safeDivide(v.learners, v.teachers),
                'Seat Coverage': safeDivide(v.seats, v.learners),
            }))
            .sort((a, b) => new Date(a.date) - new Date(b.date))

        setTrendData(processed)

        // --- 3. Compare the latest date and the previous date ---
        if (processed.length >= 2) {
            const last = processed.at(-1)
            const prev = processed.at(-2)

            const calcGrowth = (lastVal, prevVal) => {
                // Treat undefined, null, or empty as missing
                const isMissing = (v) =>
                    v === undefined || v === null || Number.isNaN(v)

                // both missing
                if (isMissing(prevVal) && isMissing(lastVal)) {
                    return { display: '0.0', direction: 'none' }
                }

                // new data where nothing before
                if ((isMissing(prevVal) || prevVal === 0) && lastVal > 0) {
                    return {
                        display: (
                            ((lastVal - prevVal) / (prevVal || 1)) *
                            100
                        ).toFixed(1),
                        direction: 'up',
                    }
                }

                // lost all data
                if (prevVal > 0 && (isMissing(lastVal) || lastVal === 0)) {
                    return {
                        display: (
                            ((lastVal - prevVal) / prevVal) *
                            100
                        ).toFixed(1),
                        direction: 'down',
                    }
                }

                // normal comparison
                const raw = ((lastVal - prevVal) / prevVal) * 100
                return {
                    display: raw.toFixed(1),
                    direction: raw > 0 ? 'up' : raw < 0 ? 'down' : 'none',
                }
            }

            const learnerRes = calcGrowth(last.learners, prev.learners)
            const teacherRes = calcGrowth(last.teachers, prev.teachers)

            setGrowthStats({
                learnerGrowthDisplay: learnerRes.display,
                learnerDirection: learnerRes.direction,
                learnerPrevValue: prev.learners,
                latestLearners: last.learners,
                teacherGrowthDisplay: teacherRes.display,
                teacherDirection: teacherRes.direction,
                teacherPrevValue: prev.teachers,
                latestTeachers: last.teachers,
                totalInspections: processed.length,
                latestDate: last.date,
                previousDate: prev.date,
            })
        } else if (processed.length === 1) {
            setGrowthStats({
                learnerGrowthDisplay: '0.0',
                learnerDirection: 'none',
                learnerPrevValue: 0,
                latestLearners: processed[0].learners,
                teacherGrowthDisplay: '0.0',
                teacherDirection: 'none',
                teacherPrevValue: 0,
                latestTeachers: processed[0].teachers,
                totalInspections: 1,
                latestDate: processed[0].date,
            })
        } else {
            setGrowthStats(null)
        }
    }, [data])

    if (!school) {
        return <NoticeBox>Select a school to view historical trends.</NoticeBox>
    }
    if (loading) {
        return <CircularLoader small />
    }
    if (error) {
        return <NoticeBox error>{error.message}</NoticeBox>
    }
    if (!trendData.length) {
        return <NoticeBox>No completed inspections found.</NoticeBox>
    }

    return (
        <Box className="historical-wrapper">
            <Box
                className="historical-header"
                display="flex"
                justifyContent="space-between"
                alignItems="center"
            >
                <h3>
                    {school.name} — Historical Trends{' '}
                    <Tag neutral>{trendData.length} inspections</Tag>
                </h3>
            </Box>

            {/* Growth Summary */}
            {growthStats && (
                <Box className="growth-grid">
                    <Card className="growth-card">
                        <h4>Learner Growth</h4>
                        <h2>
                            {growthStats.learnerGrowthDisplay === 'New' ? (
                                <>
                                    New{' '}
                                    {growthStats.learnerDirection === 'up' ? (
                                        <span className="arrow-up">↗</span>
                                    ) : null}
                                </>
                            ) : (
                                <>
                                    {growthStats.learnerGrowthDisplay}%{' '}
                                    {growthStats.learnerDirection === 'up' ? (
                                        <span className="arrow-up">↗</span>
                                    ) : growthStats.learnerDirection ===
                                      'down' ? (
                                        <span className="arrow-down">↘</span>
                                    ) : null}
                                </>
                            )}
                        </h2>
                        <p>
                            {growthStats.previousDate ? (
                                <>
                                    Compared {growthStats.previousDate} (
                                    {growthStats.learnerPrevValue}) →{' '}
                                    {growthStats.latestDate} (
                                    {growthStats.latestLearners})
                                </>
                            ) : (
                                'Only one inspection on record'
                            )}
                        </p>
                    </Card>
                    <Card className="growth-card">
                        <h4>Teacher Growth</h4>
                        <h2>
                            {growthStats.teacherGrowthDisplay === 'New' ? (
                                <>
                                    New{' '}
                                    {growthStats.teacherDirection === 'up' ? (
                                        <span className="arrow-up">↗</span>
                                    ) : null}
                                </>
                            ) : (
                                <>
                                    {growthStats.teacherGrowthDisplay}%{' '}
                                    {growthStats.teacherDirection === 'up' ? (
                                        <span className="arrow-up">↗</span>
                                    ) : growthStats.teacherDirection ===
                                      'down' ? (
                                        <span className="arrow-down">↘</span>
                                    ) : null}
                                </>
                            )}
                        </h2>
                        <p>
                            {growthStats.previousDate ? (
                                <>
                                    Compared {growthStats.previousDate} (
                                    {growthStats.teacherPrevValue}) →{' '}
                                    {growthStats.latestDate} (
                                    {growthStats.latestTeachers})
                                </>
                            ) : (
                                'Only one inspection on record'
                            )}
                        </p>
                    </Card>
                    <Card className="growth-card">
                        <h4>Inspections Completed</h4>
                        <h2>{growthStats.totalInspections}</h2>
                        <p>Total on record</p>
                    </Card>
                </Box>
            )}

            {/* Enrollment Trends */}
            <Box className="chart-card">
                <h4>Enrollment Trends</h4>
                <p>Student and teacher numbers over time</p>
                <ResponsiveContainer width="100%" height={320}>
                    <LineChart data={trendData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="date" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Line
                            type="monotone"
                            dataKey="learners"
                            stroke="#2563eb"
                            dot
                        />
                        <Line
                            type="monotone"
                            dataKey="teachers"
                            stroke="#22c55e"
                            dot
                        />
                    </LineChart>
                </ResponsiveContainer>
            </Box>

            {/* Performance Ratios */}
            <Box className="chart-card">
                <h4>Performance Ratios Over Time</h4>
                <p>Key indicators tracked across inspections</p>
                <ResponsiveContainer width="100%" height={320}>
                    <LineChart data={trendData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="date" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Line
                            type="monotone"
                            dataKey="Learner-Classroom Ratio"
                            stroke="#f59e0b"
                            dot
                        />
                        <Line
                            type="monotone"
                            dataKey="Learner-Teacher Ratio"
                            stroke="#2563eb"
                            dot
                        />
                        <Line
                            type="monotone"
                            dataKey="Seat Coverage"
                            stroke="#22c55e"
                            dot
                        />
                    </LineChart>
                </ResponsiveContainer>
            </Box>
        </Box>
    )
}

HistoricalTrends.propTypes = {
    school: PropTypes.shape({
        id: PropTypes.string.isRequired,
        name: PropTypes.string.isRequired,
    }),
}

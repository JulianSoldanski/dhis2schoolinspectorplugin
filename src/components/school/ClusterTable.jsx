import {
    Card,
    DataTable,
    DataTableHead,
    DataTableBody,
    DataTableRow,
    DataTableColumnHeader,
    DataTableCell,
    Tag,
    IconArrowDown16,
    IconArrowUp16,
} from '@dhis2/ui'
import PropTypes from 'prop-types'
import React, { useMemo, useState } from 'react'
import { validatePerformanceScore } from '../../utils/validation.js'

// ---- helpers ----
const toTime = (v) => {
    if (!v || v === 'Never') {
        return -Infinity
    }
    const t = Date.parse(v)
    return Number.isNaN(t) ? -Infinity : t
}

export function ClusterTable({
    filteredSchools,
    selectedSchool,
    setSelectedSchool,
}) {
    const [sort, setSort] = useState({ key: 'performance', dir: 'asc' })

    const toggleSort = (key, defaultDir = 'desc') => {
        setSort((prev) => {
            if (prev.key === key) {
                return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
            }
            return { key, dir: defaultDir }
        })
    }

    const Arrow = ({ name }) => {
        if (sort.key !== name) {
            return null
        }
        return sort.dir === 'asc' ? <IconArrowUp16 /> : <IconArrowDown16 />
    }
    Arrow.propTypes = {
        name: PropTypes.string,
    }

    const sorted = useMemo(() => {
        const arr = [...(filteredSchools || [])]
        const { key, dir } = sort
        if (!key) {
            return arr
        }
        const mul = dir === 'asc' ? 1 : -1

        return arr.sort((a, b) => {
            switch (key) {
                case 'lastVisit': {
                    const ta = toTime(a.lastVisit)
                    const tb = toTime(b.lastVisit)
                    return (ta - tb) * mul
                }
                case 'performance': {
                    const hasValidA = validatePerformanceScore(a.performance)
                    const hasValidB = validatePerformanceScore(b.performance)

                    // Put schools without valid performance at the end
                    if (!hasValidA && !hasValidB) {
                        return 0
                    }
                    if (!hasValidA) {
                        return 1
                    } // a goes to bottom
                    if (!hasValidB) {
                        return -1
                    } // b goes to bottom

                    const pa = Number(a.performance)
                    const pb = Number(b.performance)
                    return (pa - pb) * mul
                }
                default: {
                    const sa = (a[key] ?? '').toString()
                    const sb = (b[key] ?? '').toString()
                    return sa.localeCompare(sb) * mul
                }
            }
        })
    }, [filteredSchools, sort])

    return (
        <Card className="table-card">
            <DataTable>
                <DataTableHead>
                    <DataTableRow>
                        <DataTableColumnHeader>School</DataTableColumnHeader>
                        <DataTableColumnHeader>
                            District / Region
                        </DataTableColumnHeader>

                        <DataTableColumnHeader
                            name="lastVisit"
                            onSortIconClick={() =>
                                toggleSort('lastVisit', 'desc')
                            }
                            sortDirection={
                                sort.key === 'lastVisit' ? sort.dir : 'default'
                            }
                            sortIconTitle="Sort by last visit"
                        >
                            Last Visit <Arrow name="lastVisit" />
                        </DataTableColumnHeader>

                        <DataTableColumnHeader
                            name="performance"
                            onSortIconClick={() =>
                                toggleSort('performance', 'desc')
                            }
                            sortDirection={
                                sort.key === 'performance'
                                    ? sort.dir
                                    : 'default'
                            }
                            sortIconTitle="Sort by performance"
                        >
                            Performance <Arrow name="performance" />
                        </DataTableColumnHeader>
                    </DataTableRow>
                </DataTableHead>

                <DataTableBody>
                    {sorted.map((s) => (
                        <DataTableRow
                            key={s.id}
                            selected={selectedSchool?.id === s.id}
                            onClick={() => setSelectedSchool(s)}
                            className="clickable-row"
                        >
                            <DataTableCell>{s.name}</DataTableCell>
                            <DataTableCell>
                                {s.district}, {s.region}
                            </DataTableCell>
                            <DataTableCell>
                                {s.lastVisit || 'Never'}
                            </DataTableCell>
                            <DataTableCell>
                                {(() => {
                                    if (
                                        !validatePerformanceScore(s.performance)
                                    ) {
                                        return <span>—</span>
                                    }
                                    const score = Number(s.performance)
                                    if (score <= 3) {
                                        return <Tag negative>Critical</Tag>
                                    }
                                    if (score <= 6) {
                                        return (
                                            <Tag warning>Needs Attention</Tag>
                                        )
                                    }
                                    return <Tag positive>Good</Tag>
                                })()}
                            </DataTableCell>
                        </DataTableRow>
                    ))}
                </DataTableBody>
            </DataTable>
        </Card>
    )
}

ClusterTable.propTypes = {
    setSelectedSchool: PropTypes.func.isRequired,
    filteredSchools: PropTypes.arrayOf(
        PropTypes.shape({
            displayName: PropTypes.string,
            id: PropTypes.string,
            lastVisit: PropTypes.string,
            performance: PropTypes.oneOfType([
                PropTypes.string,
                PropTypes.number,
            ]),
        })
    ),
    selectedSchool: PropTypes.object,
}

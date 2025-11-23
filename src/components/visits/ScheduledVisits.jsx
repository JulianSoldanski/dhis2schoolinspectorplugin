import { useDataQuery } from '@dhis2/app-runtime'
import {
    DataTable,
    DataTableHead,
    DataTableBody,
    DataTableRow,
    DataTableCell,
    DataTableColumnHeader,
    NoticeBox,
} from '@dhis2/ui'
import PropTypes from 'prop-types'
import React, { useEffect, useMemo, useState } from 'react'
import { scheduledEventsQuery, orgUnitsByIdsQuery } from '../../api/tracker.js'
import './ScheduledVisits.css'

export default function ScheduledVisits({ onSelectScheduled }) {
    const { loading, error, data } = useDataQuery(scheduledEventsQuery)
    const {
        loading: orgLoading,
        error: orgError,
        data: orgData,
        refetch: refetchOrgs,
    } = useDataQuery(orgUnitsByIdsQuery, { lazy: true })

    const [orgNames, setOrgNames] = useState({})
    const [selectedId, setSelectedId] = useState(null)

    useEffect(() => {
        if (data?.events?.events?.length) {
            const orgIds = [
                ...new Set(data.events.events.map((ev) => ev.orgUnit)),
            ]
            if (orgIds.length > 0) {
                refetchOrgs({ ids: orgIds })
            }
        }
    }, [data, refetchOrgs])

    useEffect(() => {
        if (orgData?.orgs?.organisationUnits) {
            const map = {}
            orgData.orgs.organisationUnits.forEach((o) => (map[o.id] = o.name))
            setOrgNames(map)
        }
    }, [orgData])

    const events = useMemo(
        () => data?.events?.events || [],
        [data?.events?.events]
    )
    const namesReady = Object.keys(orgNames).length > 0 || !events.length

    // Sort events by proximity to today: upcoming soonest first, then recent past, then undated
    const sortedEvents = useMemo(() => {
        if (!events?.length) {
            return []
        }
        const today = new Date()
        today.setHours(0, 0, 0, 0)

        const parseDate = (iso) => {
            if (!iso) {
                return null
            }
            const t = Date.parse(iso)
            return Number.isNaN(t) ? null : new Date(t)
        }

        const withDates = events.map((ev) => ({
            ev,
            date: parseDate(ev.scheduledAt),
        }))

        const future = withDates.filter((x) => x.date && x.date >= today)
        const past = withDates.filter((x) => x.date && x.date < today)
        const noDate = withDates.filter((x) => !x.date)

        // Upcoming: ascending (earliest first)
        future.sort((a, b) => a.date - b.date)
        // Past: closest to today first (i.e., more recent past first)
        past.sort((a, b) => b.date - a.date)

        return [...future, ...past, ...noDate].map((x) => x.ev)
    }, [events])

    if (loading || orgLoading) {
        return <NoticeBox>Loading scheduled visits...</NoticeBox>
    }
    if (error) {
        return (
            <NoticeBox error>
                Unable to load scheduled visits. Please refresh the page or
                contact your administrator if the problem persists.
            </NoticeBox>
        )
    }
    if (orgError) {
        return (
            <NoticeBox error>
                Unable to load school information. Please refresh the page or
                contact your administrator if the problem persists.
            </NoticeBox>
        )
    }

    return (
        <DataTable>
            <DataTableHead>
                <DataTableRow>
                    <DataTableColumnHeader>School</DataTableColumnHeader>
                    <DataTableColumnHeader>Date</DataTableColumnHeader>
                    <DataTableColumnHeader>Status</DataTableColumnHeader>
                </DataTableRow>
            </DataTableHead>

            <DataTableBody>
                {!namesReady ? (
                    <DataTableRow>
                        <DataTableCell colSpan="3" align="center">
                            Loading school names...
                        </DataTableCell>
                    </DataTableRow>
                ) : sortedEvents.length ? (
                    sortedEvents.map((ev) => {
                        const isSelected = selectedId === ev.event
                        return (
                            <DataTableRow
                                key={ev.event}
                                selected={isSelected}
                                onClick={() => {
                                    setSelectedId(ev.event)
                                    onSelectScheduled({
                                        ...ev,
                                        orgUnitName:
                                            orgNames[ev.orgUnit] || ev.orgUnit,
                                    })
                                }}
                            >
                                <DataTableCell>
                                    {orgNames[ev.orgUnit] || ev.orgUnit}
                                </DataTableCell>
                                <DataTableCell>
                                    {ev.scheduledAt?.split('T')[0]}
                                </DataTableCell>
                                <DataTableCell>{ev.status}</DataTableCell>
                            </DataTableRow>
                        )
                    })
                ) : (
                    <DataTableRow>
                        <DataTableCell colSpan="3" align="center">
                            No scheduled visits found.
                        </DataTableCell>
                    </DataTableRow>
                )}
            </DataTableBody>
        </DataTable>
    )
}

ScheduledVisits.propTypes = {
    onSelectScheduled: PropTypes.func.isRequired,
}

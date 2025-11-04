import React, { useEffect, useState } from 'react'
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
import './ScheduledVisits.css'

const scheduledQuery = {
  events: {
    resource: 'tracker/events',
    params: {
      program: 'UxK2o06ScIe',
      status: 'SCHEDULE',
      order: 'scheduledAt:asc',
      fields: 'event,orgUnit,scheduledAt,status',
      skipPaging: true,
    },
  },
}

const orgUnitsQuery = {
  orgs: {
    resource: 'organisationUnits',
    params: ({ ids }) => ({
      filter: `id:in:[${ids.join(',')}]`,
      fields: 'id,name',
      paging: false,
    }),
  },
}

export default function ScheduledVisits({ onSelectScheduled }) {
  const { loading, error, data } = useDataQuery(scheduledQuery)
  const {
    loading: orgLoading,
    error: orgError,
    data: orgData,
    refetch: refetchOrgs,
  } = useDataQuery(orgUnitsQuery, { lazy: true })

  const [orgNames, setOrgNames] = useState({})
  const [selectedId, setSelectedId] = useState(null)

  useEffect(() => {
    if (data?.events?.events?.length) {
      const orgIds = [...new Set(data.events.events.map(ev => ev.orgUnit))]
      if (orgIds.length > 0) refetchOrgs({ ids: orgIds })
    }
  }, [data, refetchOrgs])

  useEffect(() => {
    if (orgData?.orgs?.organisationUnits) {
      const map = {}
      orgData.orgs.organisationUnits.forEach(o => (map[o.id] = o.name))
      setOrgNames(map)
    }
  }, [orgData])

  const events = data?.events?.events || []
  const namesReady = Object.keys(orgNames).length > 0 || !events.length

  if (loading || orgLoading) return <NoticeBox>Loading scheduled visits...</NoticeBox>
  if (error) return <NoticeBox error>{error.message}</NoticeBox>
  if (orgError) return <NoticeBox error>{orgError.message}</NoticeBox>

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
        ) : events.length ? (
          events.map(ev => {
            const isSelected = selectedId === ev.event
            return (
              <DataTableRow
                key={ev.event}
                selected={isSelected}
                onClick={() => {
                  setSelectedId(ev.event)
                  onSelectScheduled({
                    ...ev,
                    orgUnitName: orgNames[ev.orgUnit] || ev.orgUnit,
                  })
                }}
              >
                <DataTableCell>{orgNames[ev.orgUnit] || ev.orgUnit}</DataTableCell>
                <DataTableCell>{ev.scheduledAt?.split('T')[0]}</DataTableCell>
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

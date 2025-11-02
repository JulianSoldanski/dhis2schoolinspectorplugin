import React, { useEffect, useState } from 'react'
import { useDataQuery } from '@dhis2/app-runtime'
import {
  Table, TableHead, TableRowHead, TableCellHead,
  TableBody, TableRow, TableCell, NoticeBox
} from '@dhis2/ui'
import './ScheduledVisits.css'   // ✅ add this line
 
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
  const [selectedId, setSelectedId] = useState(null) // ✅ add selection state
 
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
    <Table dense>
      <TableHead>
        <TableRowHead>
          <TableCellHead>School</TableCellHead>
          <TableCellHead>Date</TableCellHead>
          <TableCellHead>Status</TableCellHead>
        </TableRowHead>
      </TableHead>
      <TableBody>
        {!namesReady ? (
          <TableRow>
            <TableCell colSpan="3" style={{ textAlign: 'center' }}>
              Loading school names...
            </TableCell>
          </TableRow>
        ) : events.length ? (
          events.map(ev => {
            const isSelected = selectedId === ev.event
            return (
              <TableRow
                key={ev.event}
                hover
                className={isSelected ? 'selected-row' : ''}
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  setSelectedId(ev.event)
                  onSelectScheduled({
                    ...ev,
                    orgUnitName: orgNames[ev.orgUnit] || ev.orgUnit,
                  })
                }}
              >
                <TableCell>{orgNames[ev.orgUnit] || ev.orgUnit}</TableCell>
                <TableCell>{ev.scheduledAt?.split('T')[0]}</TableCell>
                <TableCell>{ev.status}</TableCell>
              </TableRow>
            )
          })
        ) : (
          <TableRow>
            <TableCell colSpan="3" style={{ textAlign: 'center' }}>
              No scheduled visits found.
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  )
}
 
 
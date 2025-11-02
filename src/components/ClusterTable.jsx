import React, { useMemo, useState } from 'react'
import {
  Card,
  Table, TableHead, TableBody,
  TableRowHead, TableCellHead,
  TableRow, TableCell,
  Tag,
  IconArrowDown16, IconArrowUp16
} from '@dhis2/ui'
 
 
// ---- helpers ----
const toTime = (v) => {
  if (!v || v === 'Never') return -Infinity
  const t = Date.parse(v) // supports 'YYYY-MM-DD' or ISO
  return Number.isNaN(t) ? -Infinity : t
}
 
const headerBtnStyle = {
  background: 'none',
  border: 'none',
  padding: 0,
  margin: 0,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  font: 'inherit',
}
 
export function ClusterTable({ filteredSchools, selectedSchool, setSelectedSchool }) {
  const [sort, setSort] = useState({ key: 'lastVisit', dir: 'asc' })
 
  const toggleSort = (key, defaultDir = 'desc') => {
    setSort(prev => {
      if (prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
      }
      return { key, dir: defaultDir }
    })
  }
 
  const Arrow = ({ name }) => {
    if (sort.key !== name) return null
    return sort.dir === 'asc' ? <IconArrowUp16 /> : <IconArrowDown16 />
  }
 
  const sorted = useMemo(() => {
    const arr = [...(filteredSchools || [])]
    const { key, dir } = sort
    if (!key) return arr
    const mul = dir === 'asc' ? 1 : -1
 
    return arr.sort((a, b) => {
      switch (key) {
        case 'lastVisit': {
          const ta = toTime(a.lastVisit)
          const tb = toTime(b.lastVisit)
          return (ta - tb) * mul
        }
        case 'createdDate': {
          const ta = toTime(a.createdDate)
          const tb = toTime(b.createdDate)
          return (ta - tb) * mul
        }
        case 'performance': {
          const pa = Number(a.performance) || 0
          const pb = Number(b.performance) || 0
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
      <Table dense>
        <TableHead>
          <TableRowHead>
            <TableCellHead>School</TableCellHead>
            <TableCellHead>District / Region</TableCellHead>
 
            <TableCellHead>
              <button
                type="button"
                style={headerBtnStyle}
                onClick={() => toggleSort('lastVisit', 'desc')}
                title="Sort by last visit"
              >
                Last Visit <Arrow name="lastVisit" />
              </button>
            </TableCellHead>
 
            <TableCellHead>
              <button
                type="button"
                style={headerBtnStyle}
                onClick={() => toggleSort('performance', 'desc')}
                title="Sort by performance"
              >
                Performance <Arrow name="performance" />
              </button>
            </TableCellHead>
 
            <TableCellHead>
              <button
                type="button"
                style={headerBtnStyle}
                onClick={() => toggleSort('createdDate', 'desc')}
                title="Sort by created date"
              >
                School Created <Arrow name="createdDate" />
              </button>
            </TableCellHead>
          </TableRowHead>
        </TableHead>
 
        <TableBody>
          {sorted.map(s => (
            <TableRow
              key={s.id}
              hover
              onClick={() => setSelectedSchool(s)}
              className={`clickable-row ${selectedSchool?.id === s.id ? 'active' : ''}`}
              style={{ cursor: 'pointer' }}
            >
              <TableCell>{s.name}</TableCell>
              <TableCell>{s.district}, {s.region}</TableCell>
              <TableCell>{s.lastVisit || 'Never'}</TableCell>
              <TableCell>
                {(() => {
                  const score = Number(s.performance)
                  if (!score || Number.isNaN(score)) return <span>—</span>
                  if (score <= 3) return <Tag negative>Critical</Tag>
                  if (score <= 6) return <Tag warning>Needs Attention</Tag>
                  return <Tag positive>Good</Tag>
                })()}
              </TableCell>
              <TableCell>{s.createdDate}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  )
}
 
 
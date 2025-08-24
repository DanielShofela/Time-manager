import { useMemo, useState, useEffect } from 'react'
import { format, parseISO } from 'date-fns'
import clsx from 'clsx'
import { Sun, Moon, Calendar as CalendarIcon, Settings as SettingsIcon, BarChart3, Check, Plus, Edit, Trash2, ArrowLeft } from 'lucide-react'
import {
  PieChart,
  Pie,
  Cell,
  Tooltip as ReTooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Legend,
  ResponsiveContainer,
} from 'recharts'

// Types (JS Doc for readability)
/**
 * @typedef {{ id: string, name: string, icon: string, color: string, slots: number[] }} Activity
 */

const HOURS = Array.from({ length: 24 }, (_, i) => i)

const DEFAULT_ACTIVITIES = /** @type {Activity[]} */ ([
  { id: 'sleep', name: 'Sommeil', icon: '😴', color: '#1f2937', slots: [0,1,2,3,4,5,6,7] },
  { id: 'work', name: 'Travail', icon: '💼', color: '#0ea5e9', slots: [9,10,11,12,13,14,15,16] },
  { id: 'sport', name: 'Sport', icon: '🏃‍♂️', color: '#22c55e', slots: [18] },
  { id: 'meal', name: 'Repas', icon: '🍽️', color: '#f59e0b', slots: [8,13,19] },
  { id: 'relax', name: 'Détente', icon: '🎮', color: '#a78bfa', slots: [20,21,22,23] },
])

function getDateKey(date) {
  try {
    return format(date, 'yyyy-MM-dd')
  } catch {
    return format(new Date(), 'yyyy-MM-dd')
  }
}

function getSlotKey(date, hour) {
  return `${getDateKey(date)}-${String(hour).padStart(2, '0')}`
}

function polarToCartesian(cx, cy, r, angleDeg) {
  const angleRad = (angleDeg - 90) * (Math.PI / 180)
  return { x: cx + r * Math.cos(angleRad), y: cy + r * Math.sin(angleRad) }
}

function describeSector(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, endAngle)
  const end = polarToCartesian(cx, cy, r, startAngle)
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1'
  return [
    'M', cx, cy,
    'L', end.x, end.y,
    'A', r, r, 0, largeArcFlag, 1, start.x, start.y,
    'Z',
  ].join(' ')
}

function useLocalStorageState(key, initialValue) {
  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(key)
      return saved ? JSON.parse(saved) : initialValue
    } catch {
      return initialValue
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state))
    } catch {}
  }, [key, state])
  return [state, setState]
}

export default function App() {
  const [activities, setActivities] = useLocalStorageState('mh24_activities', DEFAULT_ACTIVITIES)
  const [completedSlotsRaw, setCompletedSlotsRaw] = useLocalStorageState('mh24_completed', [])
  const [currentView, setCurrentView] = useLocalStorageState('mh24_view', 'main')
  const [selectedDateStr, setSelectedDateStr] = useLocalStorageState('mh24_date', getDateKey(new Date()))
  const [darkMode, setDarkMode] = useLocalStorageState('mh24_dark', false)

  const selectedDate = useMemo(() => parseISO(selectedDateStr), [selectedDateStr])
  const completedSlots = useMemo(() => new Set(completedSlotsRaw), [completedSlotsRaw])

  // Helpers
  const hourToActivity = useMemo(() => {
    const map = new Map()
    for (const hour of HOURS) {
      for (const activity of activities) {
        if (activity.slots.includes(hour)) {
          map.set(hour, activity)
          break
        }
      }
    }
    return map
  }, [activities])

  const isHourCompleted = (hour) => completedSlots.has(getSlotKey(selectedDate, hour))

  const toggleCompleted = (hour) => {
    const key = getSlotKey(selectedDate, hour)
    const next = new Set(completedSlots)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setCompletedSlotsRaw(Array.from(next))
  }

  // CRUD helpers for activities
  const [editingActivity, setEditingActivity] = useState(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)

  const addNewActivity = () => {
    const newAct = {
      id: `a_${Date.now()}`,
      name: 'Nouvelle activité',
      icon: '✨',
      color: '#8b5cf6',
      slots: [],
    }
    setActivities([...activities, newAct])
    setEditingActivity(newAct.id)
  }

  const updateActivityField = (id, field, value) => {
    setActivities(acts => acts.map(a => a.id === id ? { ...a, [field]: value } : a))
  }

  const toggleActivitySlot = (id, hour) => {
    setActivities(acts => acts.map(a => {
      if (a.id !== id) return a
      const has = a.slots.includes(hour)
      const slots = has ? a.slots.filter(h => h !== hour) : [...a.slots, hour]
      slots.sort((x, y) => x - y)
      return { ...a, slots }
    }))
  }

  const removeActivity = (id) => {
    setActivities(acts => acts.filter(a => a.id !== id))
    if (editingActivity === id) setEditingActivity(null)
  }

  // Stats
  const activityStats = useMemo(() => {
    return activities.map(a => {
      const scheduled = a.slots.length
      const realized = a.slots.filter(h => isHourCompleted(h)).length
      const pct = scheduled > 0 ? Math.round((realized / scheduled) * 100) : 0
      return { id: a.id, name: a.name, color: a.color, scheduled, realized, pct }
    })
  }, [activities, completedSlots, selectedDateStr])

  const pieData = useMemo(() => activityStats
    .filter(s => s.realized > 0)
    .map(s => ({ name: s.name, value: s.realized, color: s.color })), [activityStats])

  const totalScheduled = useMemo(() => activityStats.reduce((sum, s) => sum + s.scheduled, 0), [activityStats])
  const totalRealized = useMemo(() => activityStats.reduce((sum, s) => sum + s.realized, 0), [activityStats])
  const activitiesWithPlan = useMemo(() => activityStats.filter(s => s.scheduled > 0), [activityStats])
  const avgPct = useMemo(() => {
    if (activitiesWithPlan.length === 0) return 0
    const v = Math.round(activitiesWithPlan.reduce((sum, s) => sum + s.pct, 0) / activitiesWithPlan.length)
    return v
  }, [activitiesWithPlan])

  const hasAnyPlan = activities.some(a => a.slots.length > 0)

  // Theming helpers
  const textColor = darkMode ? '#e5e7eb' : '#111827'

  // UI Components
  const Header = () => (
    <div className="sticky top-0 z-10 bg-gradient-to-r from-purple-600 to-blue-600 text-white">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
        <button className="btn-ghost text-white/90" onClick={() => setCurrentView('main')}>
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-xl sm:text-2xl font-bold flex-1">Mon Horloge d'Activités 24h</h1>
        <div className="hidden sm:flex items-center gap-2">
          <CalendarIcon className="w-5 h-5" />
          <input
            type="date"
            className="input max-w-[160px] text-black"
            value={selectedDateStr}
            onChange={(e) => setSelectedDateStr(e.target.value)}
          />
        </div>
        <button
          aria-label="Basculer le mode sombre"
          className="btn-ghost"
          onClick={() => setDarkMode(v => !v)}
        >
          {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
        <button className={clsx('btn-ghost', currentView === 'settings' && 'ring-2 ring-white/70')} onClick={() => setCurrentView('settings')}>
          <SettingsIcon className="w-5 h-5" />
          <span className="ml-2 hidden sm:inline">Activités</span>
        </button>
        <button className={clsx('btn-ghost', currentView === 'stats' && 'ring-2 ring-white/70')} onClick={() => setCurrentView('stats')}>
          <BarChart3 className="w-5 h-5" />
          <span className="ml-2 hidden sm:inline">Statistiques</span>
        </button>
      </div>
    </div>
  )

  const DateRowMobile = () => (
    <div className="sm:hidden bg-white dark:bg-neutral-900 px-4 py-3 border-b border-black/5 dark:border-white/10">
      <div className="max-w-6xl mx-auto flex items-center gap-3">
        <CalendarIcon className="w-5 h-5 text-gray-600 dark:text-gray-300" />
        <input
          type="date"
          className="input"
          value={selectedDateStr}
          onChange={(e) => setSelectedDateStr(e.target.value)}
        />
      </div>
    </div>
  )

  const HourSector = ({ hour }) => {
    const angleStart = hour * 15 - 90
    const angleEnd = (hour + 1) * 15 - 90
    const path = describeSector(150, 150, 140, angleStart, angleEnd)

    const a = hourToActivity.get(hour)
    const scheduled = Boolean(a)
    const completed = isHourCompleted(hour)

    const baseColor = scheduled ? a.color : (darkMode ? '#374151' : '#e5e7eb')
    const opacity = completed ? 1 : scheduled ? 0.6 : 0.3

    const centerAngle = hour * 15
    const numberPos = polarToCartesian(150, 150, 115, centerAngle)
    const tickPos = polarToCartesian(150, 150, 100, centerAngle)

    return (
      <g>
        <path
          d={path}
          fill={baseColor}
          opacity={opacity}
          className="cursor-pointer hover:opacity-100"
          onClick={() => toggleCompleted(hour)}
        />
        {/* Hour label */}
        <text x={numberPos.x} y={numberPos.y} textAnchor="middle" dominantBaseline="middle" fontSize="10" fill={textColor}>
          {hour}
        </text>
        {/* Completed badge */}
        {completed && (
          <g>
            <circle cx={tickPos.x} cy={tickPos.y} r="10" fill="#10b981" />
            <text x={tickPos.x} y={tickPos.y} textAnchor="middle" dominantBaseline="middle" fontSize="12" fill="#ffffff">✓</text>
          </g>
        )}
      </g>
    )
  }

  const Clock24h = () => (
    <div className="card p-4 relative flex items-center justify-center">
      <svg width="300" height="300" viewBox="0 0 300 300" className="select-none">
        <circle cx="150" cy="150" r="145" fill="none" stroke={darkMode ? '#111827' : '#f3f4f6'} strokeWidth="2" />
        {HOURS.map(h => <HourSector key={h} hour={h} />)}
      </svg>
      {!hasAnyPlan && (
        <div className="absolute text-sm text-gray-600 dark:text-gray-300 mt-72">
          Aucune activité programmée aujourd’hui.
        </div>
      )}
    </div>
  )

  const ActivityList = () => (
    <div className="card p-4 space-y-4">
      {activities.map(a => {
        const realized = a.slots.filter(h => isHourCompleted(h)).length
        const scheduled = a.slots.length
        return (
          <div key={a.id} className="border border-black/5 dark:border-white/10 rounded-xl p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-lg" aria-hidden>{a.icon}</span>
                <div>
                  <div className="font-semibold text-gray-900 dark:text-gray-100">{a.name}</div>
                  <div className="text-xs text-gray-500">{realized}/{scheduled} complétés</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full" style={{ backgroundColor: a.color }} />
                <button className="btn-ghost" onClick={() => { setCurrentView('settings'); setEditingActivity(a.id) }}>
                  <Edit className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {a.slots.map(h => {
                const done = isHourCompleted(h)
                return (
                  <button
                    key={h}
                    onClick={() => toggleCompleted(h)}
                    className={clsx('px-2 py-1 rounded-lg text-sm flex items-center gap-1 border',
                      done ? 'bg-green-500 text-white border-green-600' : 'bg-white/60 dark:bg-white/5 text-gray-700 dark:text-gray-200 border-black/10 dark:border-white/10 hover:bg-white/80')}
                  >
                    <Check className="w-4 h-4" /> {h}h
                  </button>
                )
              })}
              {a.slots.length === 0 && (
                <div className="text-xs text-gray-500">Aucun créneau programmé.</div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )

  const MainView = () => (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Clock24h />
      <ActivityList />
    </div>
  )

  const SettingsView = () => (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-semibold">Gestion des activités</h2>
        <button className="btn-primary" onClick={addNewActivity}>
          <Plus className="w-4 h-4 mr-2" /> Nouvelle activité
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {activities.map(a => (
          <div key={a.id} className="card p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <input
                  aria-label="Emoji"
                  className="input max-w-[72px] text-center"
                  value={a.icon}
                  onChange={(e) => updateActivityField(a.id, 'icon', e.target.value)}
                />
                <input
                  aria-label="Nom"
                  className="input"
                  value={a.name}
                  onChange={(e) => updateActivityField(a.id, 'name', e.target.value)}
                />
                <input
                  aria-label="Couleur"
                  type="color"
                  className="h-10 w-14 rounded-lg border border-black/10 dark:border-white/10"
                  value={a.color}
                  onChange={(e) => updateActivityField(a.id, 'color', e.target.value)}
                />
              </div>
              <div className="flex items-center gap-2">
                <button className={clsx('btn-ghost', editingActivity === a.id && 'ring-2 ring-purple-500')} onClick={() => setEditingActivity(id => id === a.id ? null : a.id)}>
                  <Edit className="w-4 h-4" />
                </button>
                {confirmDeleteId === a.id ? (
                  <button className="btn bg-red-500 text-white" onClick={() => { removeActivity(a.id); setConfirmDeleteId(null) }}>
                    Confirmer
                  </button>
                ) : (
                  <button className="btn-ghost" onClick={() => setConfirmDeleteId(a.id)}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {a.name.trim() === '' && (
              <div className="mt-2 text-xs text-red-600">Le nom de l’activité ne peut pas être vide.</div>
            )}

            {editingActivity === a.id && (
              <div className="mt-4">
                <div className="text-sm mb-2 text-gray-600 dark:text-gray-300">Programmer les créneaux (0-23h)</div>
                <div className="grid grid-cols-6 gap-2">
                  {HOURS.map(h => {
                    const selected = a.slots.includes(h)
                    return (
                      <button
                        key={h}
                        className={clsx('px-2 py-2 rounded-lg text-sm border',
                          selected ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white border-transparent' : 'bg-white/60 dark:bg-white/5 text-gray-700 dark:text-gray-200 border-black/10 dark:border-white/10 hover:bg-white/80')}
                        onClick={() => toggleActivitySlot(a.id, h)}
                      >
                        {h}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )

  const StatsView = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {activityStats.map(s => (
          <div key={s.id} className="card p-4">
            <div className="flex items-center justify-between">
              <div className="font-semibold">{s.name}</div>
              <span className="w-3 h-3 rounded-full" style={{ backgroundColor: s.color }} />
            </div>
            <div className="mt-2 text-sm text-gray-600 dark:text-gray-300">Prévu: {s.scheduled}h</div>
            <div className="text-sm text-gray-600 dark:text-gray-300">Réalisé: {s.realized}h</div>
            <div className="text-sm font-semibold">{s.pct}%</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-4">
          <div className="font-semibold mb-2">Répartition du temps réalisé</div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie dataKey="value" data={pieData} cx="50%" cy="50%" outerRadius={100}>
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <ReTooltip formatter={(value, name) => [`${value}h`, name]} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-4">
          <div className="font-semibold mb-2">Prévu vs Réalisé</div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activityStats.map(s => ({ name: s.name, Prévu: s.scheduled, Réalisé: s.realized }))}>
                <XAxis dataKey="name" stroke={textColor} tick={{ fill: textColor }} />
                <YAxis allowDecimals={false} stroke={textColor} tick={{ fill: textColor }} />
                <Legend />
                <ReTooltip />
                <Bar dataKey="Prévu" fill="#93c5fd" />
                <Bar dataKey="Réalisé" fill="#34d399" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  )

  const DailySummary = () => (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <div className="card p-4">
        <div className="text-sm text-gray-600 dark:text-gray-300">Temps prévu</div>
        <div className="text-2xl font-bold">{totalScheduled}h</div>
      </div>
      <div className="card p-4">
        <div className="text-sm text-gray-600 dark:text-gray-300">Temps réalisé</div>
        <div className="text-2xl font-bold">{totalRealized}h</div>
      </div>
      <div className="card p-4">
        <div className="text-sm text-gray-600 dark:text-gray-300">Nb activités</div>
        <div className="text-2xl font-bold">{activities.length}</div>
      </div>
      <div className="card p-4">
        <div className="text-sm text-gray-600 dark:text-gray-300">% moyen</div>
        <div className="text-2xl font-bold">{avgPct}%</div>
      </div>
    </div>
  )

  return (
    <div className={clsx(darkMode && 'dark')}>
      <div className="min-h-screen gradient-bg">
        <Header />
        <DateRowMobile />

        <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
          <div className="grid grid-cols-1 gap-6">
            {currentView === 'main' && <MainView />}
            {currentView === 'settings' && <SettingsView />}
            {currentView === 'stats' && <StatsView />}
          </div>

          <DailySummary />
        </main>
      </div>
    </div>
  )
}

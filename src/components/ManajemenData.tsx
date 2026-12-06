import { useState } from 'react'
import ManajemenPenjualan from './ManajemenPenjualan'
import ManajemenStok from './ManajemenStok'
import ManajemenTambahan from './ManajemenTambahan'

type TabName = 'Penjualan' | 'Stok' | 'Korporasi' | 'Distribusi' | 'Lini 1' | 'Harga Global'

export default function ManajemenData() {
  const [activeTab, setActiveTab] = useState<TabName>('Penjualan')
  const tabs: TabName[] = ['Penjualan', 'Stok', 'Korporasi', 'Distribusi', 'Lini 1', 'Harga Global']

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${activeTab === tab
                ? 'border-emerald-700 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === 'Penjualan' && <ManajemenPenjualan />}
      {activeTab === 'Stok' && <ManajemenStok />}
      {activeTab === 'Korporasi' && <ManajemenTambahan jenis="KORPORASI" />}
      {activeTab === 'Distribusi' && <ManajemenTambahan jenis="DISTRIBUSI" />}
      {activeTab === 'Lini 1' && <ManajemenTambahan jenis="LINI1" />}
      {activeTab === 'Harga Global' && <ManajemenTambahan jenis="HARGA_GLOBAL" />}
    </div>
  )
}
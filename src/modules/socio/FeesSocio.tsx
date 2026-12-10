import { useState, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuthStore } from '../auth/authStore'
import { getFeesByClient, createFeeCheckout, syncFeePayment } from './socio.api'
import { getApiErrorMessage } from '../../shared/lib/api.Error'
import { formatCurrency, formatDate, formatPeriod } from '../../shared/lib/formatters'
import SocioHeader from '../../shared/components/SocioHeader'
import SuccessBanner from '../../shared/components/SucessBanner'
import ErrorBanner from '../../shared/components/ErrorBanner'
import FeeDetailModal from './components/FeeDetailModal'
import type { Fee } from '../../shared/types'

export default function FeesSocio() {
  const { client } = useAuthStore()
  const [searchParams, setSearchParams] = useSearchParams()

  const [fees, setFees] = useState<Fee[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [detailFee, setDetailFee] = useState<Fee | null>(null)

  const [payingFeeId, setPayingFeeId] = useState<number | null>(null)
  const [syncingPayment, setSyncingPayment] = useState(false)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [paymentError, setPaymentError] = useState<string | null>(null)

  useEffect(() => {
    if (!client?.id) {
      setLoading(false)
      return undefined
    }

    let ignore = false
    setLoading(true)
    setError(null)

    getFeesByClient(client.id)
      .then((res) => {
        if (!ignore) setFees(res.data.data || [])
      })
      .catch((err) => {
        if (!ignore) setError(getApiErrorMessage(err, 'No se pudieron cargar tus cuotas.'))
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })

    return () => {
      ignore = true
    }
  }, [client?.id, reloadKey])

  // Al volver de MercadoPago sincronizamos el pago con el backend como
  // respaldo del webhook y mostramos el resultado al socio.
  /*useEffect(() => {
    const paymentStatus = searchParams.get('payment')
    const feeParam = searchParams.get('fee')

    if (!paymentStatus || !feeParam) return undefined

    const feeId = Number(feeParam)
    if (!Number.isInteger(feeId) || feeId <= 0) {
      setSearchParams({}, { replace: true })
      return undefined
    }

    let ignore = false
    setSyncingPayment(true)
    setPaymentError(null)

    syncFeePayment(feeId)
      .then((res) => {
        if (ignore) return
        const updated = res.data.data
        if (updated) {
          setFees((prev) => prev.map((fee) => (fee.id === updated.id ? updated : fee)))
        }
        // Refrescamos desde el backend para no quedar con datos viejos si el
        // listado inicial terminó antes que la sincronización.
        setReloadKey((prev) => prev + 1)

        if (updated?.paid) {
          setSuccessMessage('¡Pago acreditado! La cuota quedó marcada como pagada.')
        } else if (paymentStatus === 'pending') {
          setSuccessMessage('El pago quedó pendiente de acreditación. Te avisaremos cuando se confirme.')
        } else if (paymentStatus === 'failure') {
          setPaymentError('El pago no se completó. Podés intentarlo de nuevo.')
        } else {
          setSuccessMessage('Estamos verificando el pago. Actualizá en unos instantes si no ves el cambio.')
        }
      })
      .catch((err) => {
        if (!ignore) setPaymentError(getApiErrorMessage(err, 'No pudimos verificar el estado del pago.'))
      })
      .finally(() => {
        if (!ignore) {
          setSyncingPayment(false)
          setSearchParams({}, { replace: true })
        }
      })

    return () => {
      ignore = true
    }
  }, [searchParams, setSearchParams])*/

  useEffect(() => {
  const paymentStatus = searchParams.get('payment')
  const feeParam = searchParams.get('fee')
  if (!paymentStatus || !feeParam) return undefined

  const feeId = Number(feeParam)
  if (!Number.isInteger(feeId) || feeId <= 0) return undefined

  // Mercado Pago adjunta payment_id (o collection_id) automáticamente en las back_urls
  const rawPaymentId = searchParams.get('payment_id') || searchParams.get('collection_id')
  // Si el pago fue cancelado antes de generarse, MP a veces manda "null" como string
  const paymentId = rawPaymentId && rawPaymentId !== 'null' ? rawPaymentId : undefined

  setSyncingPayment(true)
  setPaymentError(null)
  setSuccessMessage(null)

  syncFeePayment(feeId, paymentId)
    .then((res) => {
      const updated = res.data.data
      if (updated) setFees((prev) => prev.map((f) => (f.id === updated.id ? updated : f)))
      setReloadKey((prev) => prev + 1)

      if (updated?.paid) {
        setSuccessMessage('¡Pago acreditado! La cuota quedó marcada como pagada.')
      } else if (paymentStatus === 'pending') {
        setSuccessMessage('El pago quedó pendiente de acreditación. Te avisaremos cuando se confirme.')
      } else if (paymentStatus === 'failure' || updated?.payment_status === 'rejected') {
        setPaymentError('El pago fue rechazado o no se completó. Podés intentarlo de nuevo.')
      } else {
        setSuccessMessage('Estamos verificando el pago...')
      }
    })
    .catch((err) => setPaymentError(getApiErrorMessage(err, 'No pudimos verificar el estado del pago.')))
    .finally(() => {
      setSyncingPayment(false)
      setSearchParams({}, { replace: true })
    })
}, [searchParams, setSearchParams])

  const sortedFees = useMemo(() => {
    return [...fees].sort((a, b) => {
      const periodDiff = b.period.localeCompare(a.period)
      if (periodDiff !== 0) return periodDiff

      const timeA = a.generated_at ? new Date(a.generated_at).getTime() : 0
      const timeB = b.generated_at ? new Date(b.generated_at).getTime() : 0
      const timeDiff = timeB - timeA
      return timeDiff !== 0 ? timeDiff : b.id - a.id
    })
  }, [fees])

  const pendingFees = sortedFees.filter((fee) => !fee.paid)
  const pendingTotal = pendingFees.reduce((sum, fee) => sum + fee.total, 0)

  const handlePay = async (fee: Fee) => {
    setPayingFeeId(fee.id)
    setPaymentError(null)
    setSuccessMessage(null)

    try {
      const res = await createFeeCheckout(fee.id)
      const initPoint = res.data.data?.initPoint
      if (!initPoint) {
        throw new Error('MercadoPago no devolvió una URL de pago.')
      }
      window.location.href = initPoint
    } catch (err) {
      setPaymentError(getApiErrorMessage(err, 'No se pudo iniciar el pago. Intentá de nuevo.'))
      setPayingFeeId(null)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <SocioHeader title="Mis cuotas" />

      <main className="max-w-3xl w-full mx-auto px-4 py-8 flex-1 space-y-6">
        <SuccessBanner message={successMessage} onClose={() => setSuccessMessage(null)} />
        <ErrorBanner message={paymentError} onClose={() => setPaymentError(null)} />

        {syncingPayment && (
          <p className="text-center text-sm text-gray-500">Verificando el estado del pago...</p>
        )}

        {loading && <p className="text-center text-gray-500 py-16">Cargando tus cuotas...</p>}

        {error && !loading && (
          <div className="text-center py-16">
            <p className="text-red-600">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((prev) => prev + 1)}
              className="mt-4 px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg transition"
            >
              Reintentar
            </button>
          </div>
        )}

        {!loading && !error && sortedFees.length === 0 && (
          <p className="text-center text-gray-500 py-16">
            No tenés cuotas generadas todavía.
          </p>
        )}

        {!loading && !error && sortedFees.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs text-center">
                <span className="text-xs text-gray-500 block">Cuotas pendientes</span>
                <span className="text-lg font-bold text-amber-700">
                  {pendingFees.length}
                </span>
              </div>
              <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs text-center">
                <span className="text-xs text-gray-500 block">Total pendiente</span>
                <span className="text-lg font-bold text-gray-800">
                  {formatCurrency(pendingTotal)}
                </span>
              </div>
            </div>

            <div className="space-y-4">
              {sortedFees.map((fee) => (
                <article
                  key={fee.id}
                  className={`border border-gray-200 rounded-xl p-5 space-y-4 transition-colors ${ fee.paid ? 'bg-gray-200 shadow-none' : 'bg-white shadow-sm'}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                        Período
                      </p>
                      <h2 className="text-lg font-bold text-gray-900">
                        {formatPeriod(fee.period)}
                      </h2>
                      {fee.generated_at && (
                        <p className="text-xs text-gray-400 mt-0.5">
                          Generada el {formatDate(fee.generated_at)}
                        </p>
                      )}
                      {fee.paid && fee.paid_at && (
                        <p className="text-xs text-emerald-600 mt-0.5">
                          Pagada el {formatDate(fee.paid_at)}
                        </p>
                      )}
                    </div>
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                        fee.paid
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {fee.paid ? 'Pagada' : 'Pendiente'}
                    </span>
                  </div>

                  <div className="flex items-end justify-between border-t border-gray-100 pt-3 gap-3">
                    <div>
                      <p className="text-xs text-gray-400">Total</p>
                      <p className="text-xl font-bold text-gray-900">
                        {formatCurrency(fee.total)}
                      </p>
                    </div>
                    <div className="text-right text-xs text-gray-500">
                      <p>Base: {formatCurrency(fee.base_amount)}</p>
                      <p>Cursos: {formatCurrency(fee.courses_amount)}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailFee(fee)}
                      className="text-sm font-semibold px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition"
                    >
                      Ver detalle
                    </button>
                    <button
                      type="button"
                      disabled
                      title="Próximamente"
                      className="text-sm font-semibold px-4 py-2 rounded-lg bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed disabled:opacity-70"
                    >
                      Ver factura
                    </button>
                    {!fee.paid && (
                      <button
                        type="button"
                        onClick={() => handlePay(fee)}
                        disabled={payingFeeId === fee.id || syncingPayment}
                        className="text-sm font-semibold px-4 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition disabled:opacity-70 disabled:cursor-not-allowed"
                      >
                        {payingFeeId === fee.id ? 'Redirigiendo...' : 'Pagar'}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </main>

      <FeeDetailModal fee={detailFee} onClose={() => setDetailFee(null)} />
    </div>
  )
}

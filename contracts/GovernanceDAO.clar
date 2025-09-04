;; GovernanceDAO.clar
;; Governance for disaster relief fund allocation on Stacks
;; Supports proposal creation, quadratic voting, and execution

;; Constants
(define-constant ERR_UNAUTHORIZED u100)
(define-constant ERR_PROPOSAL_EXISTS u101)
(define-constant ERR_NO_PROPOSAL u102)
(define-constant ERR_VOTING_ENDED u103)
(define-constant ERR_VOTING_ACTIVE u104)
(define-constant ERR_INSUFFICIENT_BALANCE u105)
(define-constant ERR_ALREADY_VOTED u106)
(define-constant ERR_INVALID_AMOUNT u107)
(define-constant ERR_QUORUM_NOT_MET u108)
(define-constant ERR_TIMELOCK_NOT_MET u109)
(define-constant ERR_INVALID_INPUT u110)
(define-constant MIN_PROPOSAL_THRESHOLD u1000)
(define-constant VOTING_PERIOD u1440) ;; ~10 days
(define-constant QUORUM_PERCENT u20) ;; 20% quorum
(define-constant TIMELOCK_PERIOD u720) ;; ~5 days
(define-constant MAX_DESCRIPTION_LEN u500)
(define-constant ZERO_PRINCIPAL 'SP000000000000000000002Q6VF78)

;; Data Variables
(define-data-var admin principal tx-sender)
(define-data-var total-supply uint u0)
(define-data-var proposal-counter uint u0)

;; Data Maps
(define-map proposals
  { proposal-id: uint }
  { proposer: principal, description: (string-utf8 500), target: principal, amount: uint,
    start-block: uint, end-block: uint, for-votes: uint, against-votes: uint, executed: bool, passed: bool }
)
(define-map votes
  { proposal-id: uint, voter: principal }
  { vote-amount: uint, direction: bool }
)
(define-map balances principal uint)

;; Private Functions
(define-private (is-admin (caller principal))
  (is-eq caller (var-get admin))
)

(define-private (calculate-quadratic-vote (amount uint))
  (unwrap-panic (pow amount u5000)) ;; Simplified sqrt
)

(define-private (check-quorum (proposal-id uint))
  (let ((proposal (unwrap-panic (map-get? proposals {proposal-id: proposal-id})))
        (total-votes (+ (get for-votes proposal) (get against-votes proposal))))
    (>= (* total-votes u100) (* (var-get total-supply) QUORUM_PERCENT))
  )
)

;; Public Functions
(define-public (mint-tokens (recipient principal) (amount uint))
  (begin
    (asserts! (is-admin tx-sender) (err ERR_UNAUTHORIZED))
    (asserts! (not (is-eq recipient ZERO_PRINCIPAL)) (err ERR_INVALID_INPUT))
    (asserts! (> amount u0) (err ERR_INVALID_AMOUNT))
    (map-set balances recipient (+ (default-to u0 (map-get? balances recipient)) amount))
    (var-set total-supply (+ (var-get total-supply) amount))
    (ok true)
  )
)

(define-public (create-proposal (description (string-utf8 500)) (target principal) (amount uint))
  (let ((balance (default-to u0 (map-get? balances tx-sender)))
        (proposal-id (+ (var-get proposal-counter) u1))
        (current-block block-height))
    (asserts! (>= balance MIN_PROPOSAL_THRESHOLD) (err ERR_INSUFFICIENT_BALANCE))
    (asserts! (<= (len description) MAX_DESCRIPTION_LEN) (err ERR_INVALID_INPUT))
    (asserts! (> amount u0) (err ERR_INVALID_AMOUNT))
    (asserts! (not (is-eq target ZERO_PRINCIPAL)) (err ERR_INVALID_INPUT))
    (asserts! (is-none (map-get? proposals {proposal-id: proposal-id})) (err ERR_PROPOSAL_EXISTS))
    (map-set proposals
      {proposal-id: proposal-id}
      { proposer: tx-sender, description: description, target: target, amount: amount,
        start-block: current-block, end-block: (+ current-block VOTING_PERIOD),
        for-votes: u0, against-votes: u0, executed: false, passed: false }
    )
    (var-set proposal-counter proposal-id)
    (ok proposal-id)
  )
)

(define-public (vote-on-proposal (proposal-id uint) (amount uint) (for-vote bool))
  (let ((proposal (unwrap-panic (map-get? proposals {proposal-id: proposal-id})))
        (balance (default-to u0 (map-get? balances tx-sender)))
        (vote-weight (calculate-quadratic-vote amount)))
    (asserts! (<= block-height (get end-block proposal)) (err ERR_VOTING_ENDED))
    (asserts! (>= balance amount) (err ERR_INSUFFICIENT_BALANCE))
    (asserts! (> amount u0) (err ERR_INVALID_AMOUNT))
    (asserts! (is-none (map-get? votes {proposal-id: proposal-id, voter: tx-sender})) (err ERR_ALREADY_VOTED))
    (map-set balances tx-sender (- balance amount))
    (map-set votes {proposal-id: proposal-id, voter: tx-sender} {vote-amount: vote-weight, direction: for-vote})
    (map-set proposals {proposal-id: proposal-id}
      (merge proposal {for-votes: (if for-vote (+ (get for-votes proposal) vote-weight) (get for-votes proposal)),
                      against-votes: (if for-vote (get against-votes proposal) (+ (get against-votes proposal) vote-weight))}))
    (ok true)
  )
)

(define-public (end-voting (proposal-id uint))
  (let ((proposal (unwrap-panic (map-get? proposals {proposal-id: proposal-id}))))
    (asserts! (> block-height (get end-block proposal)) (err ERR_VOTING_ACTIVE))
    (asserts! (not (get executed proposal)) (err ERR_NO_PROPOSAL))
    (let ((passed (and (check-quorum proposal-id) (> (get for-votes proposal) (get against-votes proposal)))))
      (map-set proposals {proposal-id: proposal-id} (merge proposal {passed: passed}))
      (ok passed)
    )
  )
)

(define-public (execute-proposal (proposal-id uint))
  (let ((proposal (unwrap-panic (map-get? proposals {proposal-id: proposal-id}))))
    (asserts! (get passed proposal) (err ERR_NO_PROPOSAL))
    (asserts! (not (get executed proposal)) (err ERR_NO_PROPOSAL))
    (asserts! (>= block-height (+ (get end-block proposal) TIMELOCK_PERIOD)) (err ERR_TIMELOCK_NOT_MET))
    (map-set proposals {proposal-id: proposal-id} (merge proposal {executed: true}))
    (ok true)
  )
)

;; Read-only Functions
(define-read-only (get-balance (account principal))
  (default-to u0 (map-get? balances account))
)
(define-read-only (get-proposal (proposal-id uint))
  (map-get? proposals {proposal-id: proposal-id})
)
(define-read-only (get-vote (proposal-id uint) (voter principal))
  (map-get? votes {proposal-id: proposal-id, voter: voter})
)
(define-read-only (get-total-supply)
  (var-get total-supply)
)
(define-read-only (get-proposal-count)
  (var-get proposal-counter)
)